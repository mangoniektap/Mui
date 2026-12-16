#!/bin/sh
# @file 在应用构建前同步 Mui 子模块，并按需安装 Web 依赖。
set -eu

fail() {
  printf '[Mui] %s\n' "$*" >&2
  exit 1
}

case "${1:-}" in
  web|android) platform=$1 ;;
  *) fail "Usage: sync-mui.sh web|android" ;;
esac
mode=${2:-}
case "$mode" in
  ""|--prepare|--gradle) ;;
  *) fail "Usage: sync-mui.sh web|android [--prepare|--gradle]" ;;
esac

# @brief 自动检查只连接一次。备用地址仅用于用户手动执行的命令，仍校验 github.com 证书。
syncFailed() {
  if [ "$mode" = --gradle ]; then
    # 配置缓存校验失败后，Gradle 会重新运行 settings。将失败交给本次配置处理。
    mkdir -p .gradle
    date +%s > .gradle/mui-sync-failed
  fi
  printf '\n[Mui] 同步失败，已停止构建。请在项目根目录执行以下命令：\n' >&2
  printf 'git -c http.curloptResolve=github.com:443:20.205.243.166 -c "alias.mui-sync=!sh ./scripts/sync-mui.sh" mui-sync %s --prepare\n' "$platform" >&2
  fail "同步成功后，请重新运行原来的构建命令。"
}

muiPath=libs/mui
cd "$(git rev-parse --show-toplevel)"
lockPath=$(git rev-parse --path-format=absolute --git-path mui-sync.lock)
preparedPath=$(git rev-parse --path-format=absolute --git-path "mui-prepared-$platform")

# @brief 串行执行同步和安装，避免并发修改同一个子模块。
waitCount=0
until mkdir "$lockPath" 2>/dev/null; do
  [ -d "$lockPath" ] || fail "Cannot create lock: $lockPath"
  [ "$waitCount" -lt 60 ] || fail "Timed out waiting for $lockPath"
  sleep 1
  waitCount=$((waitCount + 1))
done
trap 'rmdir "$lockPath"' EXIT
trap 'exit 1' HUP INT TERM

if [ "$platform" = android ] && [ -f .gradle/mui-sync-failed ]; then
  failedAt=$(cat .gradle/mui-sync-failed)
  rm -f .gradle/mui-sync-failed
  if [ "$mode" = --gradle ] && [ "$failedAt" -ge "$(($(date +%s) - 60))" ]; then
    syncFailed
  fi
fi

gitLink=$(git ls-files --stage -- "$muiPath")
case "$gitLink" in
  "160000 "*) ;;
  *) fail "Register $muiPath as a Git submodule before building." ;;
esac

# 首次直接克隆一次，避免 submodule update 在网络故障时自动重试克隆。
export GIT_TERMINAL_PROMPT=0
verified=false
if [ ! -e "$muiPath/.git" ]; then
  git submodule init -- "$muiPath" >&2
  if [ -d "$(git rev-parse --git-path "modules/$muiPath")" ]; then
    git submodule update --quiet --no-fetch --checkout -- "$muiPath" >&2 || syncFailed
  else
    url=$(git config --get "submodule.$muiPath.url") || fail "请检查 .gitmodules 中的 $muiPath。"
    git -c credential.interactive=never clone --quiet --branch main -- "$url" "$muiPath" >&2 || syncFailed
    git submodule absorbgitdirs -- "$muiPath" >&2
    git -C "$muiPath" checkout --quiet --detach refs/remotes/origin/main >&2
    verified=true
  fi
fi

[ -e "$muiPath/.git" ] && [ -z "$(git -C "$muiPath" rev-parse --show-prefix)" ] ||
  fail "Invalid submodule at $muiPath."
muiCommit=$(git -C "$muiPath" rev-parse HEAD)
# 手动成功后只允许下一次启动复用相同的已核验版本，过期或切换版本后恢复正常检查。
if [ -f "$preparedPath" ]; then
  now=$(date +%s)
  if read -r verifiedAt verifiedCommit < "$preparedPath" && [ "$mode" != --prepare ] &&
     [ "$verifiedCommit" = "$muiCommit" ] &&
     [ "$(git -C "$muiPath" rev-parse --verify refs/remotes/origin/main)" = "$muiCommit" ] &&
     [ "$verifiedAt" -le "$now" ] && [ "$verifiedAt" -ge "$((now - 600))" ]; then
    verified=true
  fi
  rm -f "$preparedPath"
fi
if ! "$verified"; then
  git -C "$muiPath" -c credential.interactive=never \
    -c http.lowSpeedLimit=1 -c http.lowSpeedTime=15 fetch --quiet --no-tags origin \
    '+refs/heads/main:refs/remotes/origin/main' >&2 || syncFailed
fi
remoteCommit=$(git -C "$muiPath" rev-parse --verify refs/remotes/origin/main)
# 子模块只消费已核验的远端版本，SHA 相同时也清理本地改动。
localChanges=$(git -C "$muiPath" status --porcelain --untracked-files=normal)
if [ "$muiCommit" != "$remoteCommit" ] || [ -n "$localChanges" ]; then
  git -C "$muiPath" checkout --quiet --detach --force "$remoteCommit" >&2
  git -C "$muiPath" clean -fdq >&2
  remaining=$(git -C "$muiPath" status --porcelain --untracked-files=normal)
  [ -z "$remaining" ] || fail "Cannot clean $muiPath."
  printf '[Mui] Synced %s to %s.\n' "$muiPath" "$remoteCommit" >&2
  muiCommit=$remoteCommit
fi

if [ "$platform" = web ]; then
  webPath="$muiPath/web"
  installStamp="$webPath/node_modules/.mui-install"
  runtime=$(node -p '[process.platform, process.arch, process.versions.modules].join("/")')
  manifestHash=$(git hash-object "$webPath/package.json" "$webPath/package-lock.json")
  if [ -f "$webPath/.npmrc" ]; then
    manifestHash="$manifestHash $(git hash-object "$webPath/.npmrc")"
  fi
  installKey="$runtime $manifestHash"
  if [ ! -f "$installStamp" ] || [ ! -f "$webPath/node_modules/.package-lock.json" ] ||
     [ "$(cat "$installStamp")" != "$installKey" ]; then
    npm ci --prefix "$webPath" --include=dev --prefer-offline --no-audit --no-fund >&2
    printf '%s\n' "$installKey" > "$installStamp"
  fi
fi

if [ "$mode" = --prepare ]; then
  printf '%s %s\n' "$(date +%s)" "$muiCommit" > "$preparedPath"
  printf '[Mui] 手动同步成功，请在 10 分钟内重新启动构建。\n' >&2
fi
printf '[Mui] %s\n' "$muiCommit" >&2
printf '%s\n' "$muiCommit"

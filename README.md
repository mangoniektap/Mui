# 禁止非开发者修改

开发与维护请参阅 [MUI 组件结构规范](docs/component-architecture.md)，其中说明 Web 与 Kotlin 的分层、玻璃引擎调用方式、参数边界和验收方法。

## 此项目包括基于以下技术栈的Mui视觉组件

| 目录 | 技术栈 | 内容 |
| --- | --- | --- |
| `web/` | React · TypeScript · Tailwind · Vite · radix-ui · @base-ui/react | oklch 令牌 + 焦点环 + lucide 图标 |
| `kotlin/` | Compose · Compose BOM · AGP · Gradle | Android library `mui-ui`（compileSdk / minSdk） |

```
Mui/
├── README.md               # 产品说明
├── start.bat               # 启动web预览
├── web/                    # React 实现
└── kotlin/                 # Kotlin 实现
```

## 设计令牌

Web 与 Kotlin 的公共默认值维护在 [令牌源目录](web/src/styles/tokens/)。单个组件的样式和动效在[对应预设](web/src/styles/presets/)中调整。共享尺寸、交互状态和动效集中在 [system.css](web/src/styles/tokens/system.css)，基础玻璃材质在 [glass.css](web/src/styles/tokens/glass.css)。预览站的「令牌」页可以查询明暗默认值并局部试调玻璃。

在仓库根目录执行 `node tools/tokens.mjs` 更新两端产物，执行 `node tools/tokens.mjs --check` 只检查差异。请将源文件、生成文件和校验清单一起提交。详见[令牌维护说明](docs/component-architecture.md#跨端令牌维护)。

## Android 组件调用

应用根使用 `MuiTheme { … }`。主题负责默认底色和玻璃采样，按钮负责按压与内容动效。图文按钮使用 `MuiIcon` 和 `MuiText`，纯图标操作使用 `MuiIconButton`。图片背景、透明宿主和旧版迁移见 [Compose 调用规范](docs/component-architecture.md#compose-调用规范)。

## MUI 调用方自动更新规范

所有 Web、Android 和桌面壳接入项目都必须在开发启动、IDE 项目同步和构建读取 MUI 前自动检查 `origin/main`。首次运行自动初始化 `libs/mui`，日常使用无需手动更新。命令行、IDE、CI 和直接启动底层构建工具的入口应共用同一套逻辑，不能只在某个包装命令中检查。

### 登记子模块

在接入项目的 Git 根目录执行一次。将本仓库的 [同步脚本](integrations/sync-mui.sh) 保存为接入项目的 `scripts/sync-mui.sh`，并随项目提交。Windows 使用 Git for Windows 随附的 shell。

```bash
git submodule add -b main https://github.com/mangoniektap/Mui.git libs/mui
git -C libs/mui checkout --detach
git add .gitmodules libs/mui scripts/sync-mui.sh .gitattributes
```

在接入项目的 `.gitattributes` 中添加 `scripts/sync-mui.sh text eol=lf`。已接入的项目可以沿用现有子模块路径 `libs/mui`。旧配置如果使用了 sparse checkout 或浅克隆，请执行 `git -C libs/mui sparse-checkout disable`，并仅在浅克隆时执行 `git -C libs/mui fetch --unshallow origin`。

### 同步行为与验收

以 [integrations/sync-mui.sh](integrations/sync-mui.sh) 为唯一脚本模板。接入项目将副本保存在子模块外，保证首次检出也能启动。模板变更时同步更新各项目副本。由构建入口在项目根目录调用脚本，Android 传 `android`，Web 传 `web`。

1. 用 `git -C libs/mui rev-parse HEAD` 读取本地提交 SHA。
2. 用 `git fetch` 更新 `origin/main`，Git 按需下载本地缺失的对象。
3. Android、Web 和桌面壳始终使用已核验的 `origin/main`。即使 SHA 相同，也会强制覆盖子模块内已暂存和未暂存的修改，清理未被忽略的未跟踪文件和目录。提交分叉时直接切换至远端提交，不做备份。请仅在独立 Mui 仓库开发组件。

脚本输出实际使用的 SHA。验证新版本后，可执行 `git add libs/mui` 并提交来记录该版本。

### GitHub 连接失败时的处理

正常入口只尝试一次。首次克隆或拉取失败时，脚本立即以非零状态退出，并在终端打印适用于当前平台的命令。Vite、Tauri、Android Studio 和 Gradle 都必须停止本次构建，禁止自动重试、自动切换 IP 或沿用旧版继续打包。

在**调用项目根目录**复制执行日志中的一条命令。以下命令适用于 Windows CMD 和 PowerShell。

**Web / Tauri（M11BU）**

```shell
git -c http.curloptResolve=github.com:443:20.205.243.166 -c "alias.mui-sync=!sh ./scripts/sync-mui.sh" mui-sync web --prepare
```

**Android（Mcoc、MView、Memorize）**

```shell
git -c http.curloptResolve=github.com:443:20.205.243.166 -c "alias.mui-sync=!sh ./scripts/sync-mui.sh" mui-sync android --prepare
```

`-c` 仅为这次手动同步指定 GitHub 地址，保留 HTTPS 证书校验。若该地址也不可用，恢复网络后可去掉 `-c http.curloptResolve=github.com:443:20.205.243.166` 再手动执行。同步成功后，10 分钟内重新启动原构建，例如 `npm run tauri build` 或 `.\gradlew.bat :app:assembleDebug`。脚本在 Git 元数据目录中记录本次核验的 SHA，仅供同一项目、同一平台的下一次启动使用。超时、版本变化或已使用后，恢复常规联网检查。

验收时核对正常入口与配置缓存下的行为。对照 `git -C libs/mui rev-parse HEAD` 与远端 `main`，模拟断网并检查退出码和命令，手动同步后重新构建，再确认后续构建恢复联网。检查各平台同步后子模块干净且与远端版本一致。不得改动主项目的暂存区或自动提交。

### 同一台机器反复连接超时

如果手动同步成功，但后续构建又报 `github.com:443` 超时，先确认 `libs/mui` 已初始化，且 `origin` 使用 GitHub HTTPS 地址。在调用项目根目录分别测试默认连接和指定地址。已有本地配置时，第一条连接测试也会使用该配置。

```shell
git -C libs/mui config --local --get-all http.curloptResolve
git -C libs/mui ls-remote origin refs/heads/main
git -C libs/mui -c http.curloptResolve=github.com:443:20.205.243.166 ls-remote origin refs/heads/main
```

仅当默认连接反复超时、指定地址能返回 `main` 的 SHA，且第一条命令没有列出已有映射时，才在本机为这个子模块保存已验证的地址。示例 IP 可能变化。首次克隆尚未完成时，先用上面的 `--prepare` 命令初始化子模块。

```shell
git -C libs/mui config --local http.curloptResolve github.com:443:20.205.243.166
git -C libs/mui ls-remote origin refs/heads/main
```

连续执行两次原构建命令，确认两次都能核验远端版本。此配置仅影响本地子模块，保留 HTTPS 证书校验。不要写入全局 Git 配置或同步脚本。每次构建仍按原规则检查远端，失败即停止。

切换网络、默认连接恢复或指定地址失效时，移除这条映射并重新测试。

```shell
git -C libs/mui config --local --fixed-value --unset-all http.curloptResolve github.com:443:20.205.243.166
git -C libs/mui ls-remote origin refs/heads/main
```

### Android 接入

让 `ANDROID_HOME` 指向安装了 Mui 所需 compileSdk 的 Android SDK，供接入项目和包含构建使用。

将下方代码添加到接入项目的 `settings.gradle.kts`。放在 `pluginManagement` 和 `plugins` 块之后、引用 Mui 的位置之前。Android Studio 和 Gradle 命令行共用这个设置。

```kotlin
// 在加载 Mui 之前同步。读取 exec 输出，让 Gradle 复用配置缓存前也会重新检查远端。
val muiSync = providers.exec {
    workingDir(settingsDir)
    commandLine("git", "-c", "alias.mui-sync=!sh ./scripts/sync-mui.sh", "mui-sync", "android", "--gradle")
    isIgnoreExitValue = true
}
val muiLog = muiSync.standardError.asText.get().trim()
if (muiSync.result.get().exitValue != 0) {
    // 消费本次同步失败，下次启动重新检查远端。
    file(".gradle/mui-sync-failed").delete()
    throw GradleException("[Mui] 自动同步失败\n$muiLog")
}
logger.lifecycle(muiLog)

val muiBuild = file("libs/mui/kotlin")
if (!muiBuild.resolve("settings.gradle.kts").isFile) {
    throw GradleException("[Mui] 同步后缺少 libs/mui/kotlin/settings.gradle.kts")
}

includeBuild(muiBuild) {
    dependencySubstitution {
        substitute(module("com.mui:mui-ui")).using(project(":mui-ui"))
    }
}
```

在应用模块的 `build.gradle.kts` 中添加依赖。

```kotlin
dependencies {
    implementation("com.mui:mui-ui:0.1.0")
}
```

### Web 接入

像 M11BU 一样，在 `vite.config.ts` 的配置函数内同步，覆盖 Vite 直启、npm 和 Tauri。开发与构建脚本分别执行 `vite` 和 `vite build`，需要类型检查时在同步后运行。预览已构建产物可跳过同步。保留项目原有插件和配置，React 与 React DOM 由应用和 MUI 共用。

```ts
import { execFileSync } from "node:child_process"
import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"

const projectRoot = fileURLToPath(new URL("./", import.meta.url))
const mui = fileURLToPath(new URL("./libs/mui/web/src", import.meta.url))

export default defineConfig(({ command, isPreview }) => {
  if (!isPreview) {
    const options = { cwd: projectRoot, stdio: "inherit" } as const
    execFileSync("git", ["-c", "alias.mui-sync=!sh ./scripts/sync-mui.sh", "mui-sync", "web"], options)
    if (command === "build") {
      execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], options)
    }
  }
  return { resolve }
})

// vite.config.ts 中的 resolve
const resolve = {
  dedupe: ["react", "react-dom"],
  alias: [
    { find: /^@\/components\/ui\//, replacement: mui + "/components/ui/" },
    { find: /^@\/styles\//, replacement: mui + "/styles/" },
    { find: /^@\/hooks\//, replacement: mui + "/hooks/" },
    { find: /^@\/lib\/utils$/, replacement: mui + "/lib/utils.ts" },
    { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
  ],
}
```

在 `tsconfig.json` 的 `compilerOptions.paths` 中配置相同的路径。应用如有自己的 hooks 或业务控件，请使用应用内的相对导入或单独的别名。

```json
{
  "@/components/ui/*": ["./libs/mui/web/src/components/ui/*"],
  "@/styles/*": ["./libs/mui/web/src/styles/*"],
  "@/hooks/*": ["./libs/mui/web/src/hooks/*"],
  "@/lib/utils": ["./libs/mui/web/src/lib/utils.ts"],
  "@/*": ["./src/*"]
}
```

在应用的 `src/index.css` 开头载入 Mui 样式，并显式扫描组件源码。

```css
@import "../libs/mui/web/src/index.css";
@source "../libs/mui/web/src/components/ui";
@source "../libs/mui/web/src/styles/surfaces";
```

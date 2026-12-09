# 禁止非开发者修改

## 此项目包括基于以下技术栈的Mui视觉组件

| 目录 | 技术栈 | 内容 |
| --- | --- | --- |
| `web/` | React · TypeScript · Tailwind · Vite · radix-ui · @base-ui/react | oklch 令牌 + 焦点环 + lucide 图标 |
| `kotlin/` | Compose · Compose BOM · AGP · Gradle | Android library `mui-ui`（compileSdk / minSdk） |

```
Mui/
├── README.md               # 产品说明
├── git.bat/.ps1            # git管理工具
├── start.bat               # 启动web预览
├── web/                    # React 实现
└── kotlin/                 # Kotlin 实现
```

#### 登记子模块

在接入项目的 Git 根目录执行一次。将本仓库的 [同步脚本](integrations/sync-mui.sh) 保存为接入项目的 `scripts/sync-mui.sh`，并随项目提交。Windows 使用 Git for Windows 随附的 shell。

```bash
git submodule add -b main https://github.com/mangoniektap/Mui.git libs/mui
git -C libs/mui checkout --detach
git add .gitmodules libs/mui scripts/sync-mui.sh .gitattributes
```

在接入项目的 `.gitattributes` 中添加 `scripts/sync-mui.sh text eol=lf`。已接入的项目可以沿用现有子模块路径 `libs/mui`。旧配置如果使用了 sparse checkout 或浅克隆，请执行 `git -C libs/mui sparse-checkout disable`，并仅在浅克隆时执行 `git -C libs/mui fetch --unshallow origin`。

克隆接入项目后，执行 `git submodule update --init -- libs/mui` 检出项目记录的版本。IDE 同步、开发服务器和构建直接使用本地子模块。

#### 检查与更新 Mui

需要检查更新时，从接入项目根目录运行 `sh ./scripts/sync-mui.sh android` 或 `sh ./scripts/sync-mui.sh web`。同步脚本按以下顺序处理：

1. 用 `git -C libs/mui rev-parse HEAD` 读取本地提交 SHA。
2. 用 `git -C libs/mui ls-remote --exit-code --refs origin refs/heads/main` 查询远端提交 SHA。这一步需要联网，只查询引用。
3. 两个 SHA 一致时直接使用本地版本。SHA 不同时才执行 `git fetch`，确认可以快进后切到新提交。

脚本会输出实际使用的 SHA。远端查询失败时，本地检出仍可供构建使用。子模块包含本地修改、检出了开发分支或无法快进时，同步脚本会提示并停止。验证新版本后，可执行 `git add libs/mui` 并提交来记录该版本。

### Android 接入

让 `ANDROID_HOME` 指向安装了 Mui 所需 compileSdk 的 Android SDK，供接入项目和包含构建使用。

将下方代码添加到接入项目的 `settings.gradle.kts`。放在 `pluginManagement` 和 `plugins` 块之后、引用 Mui 的位置之前。Android Studio 和 Gradle 命令行共用这个设置。

```kotlin
val muiBuild = file("libs/mui/kotlin")
if (!muiBuild.resolve("settings.gradle.kts").isFile) {
    throw GradleException("Mui 子模块未初始化。请在项目根目录运行 git submodule update --init -- libs/mui")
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

在接入项目的 `package.json` 中添加独立的同步命令。

```json
{
  "scripts": {
    "mui:sync": "git -c \"alias.mui-sync=!sh ./scripts/sync-mui.sh\" mui-sync web",
    "dev": "vite",
    "build": "tsc && vite build"
  }
}
```

首次检出后运行 `npm ci --prefix libs/mui/web` 安装 Mui Web 依赖。后续运行 `npm run mui:sync` 时，脚本会检查并按需重装依赖。Vite 从子模块读取组件，和应用共用 React 与 React DOM。精确别名需要放在应用的 `@` 别名前。

```ts
import { fileURLToPath, URL } from "node:url"

const mui = fileURLToPath(new URL("./libs/mui/web/src", import.meta.url))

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

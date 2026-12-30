# 野渡 · WILDBOUND

中文单人 3D 动物生存游戏，当前整理基线为 **v2.7.0**。玩家可以带着角马家庭安家、陪幼狮学会独猎，也可以率领队伍完成五章迁徙。使用 TypeScript、Three.js 和 Vite。

**[项目档案 · 从这里开始](docs/index.html)**　完整下载源码并解压，双击 `docs/index.html`。不需要安装依赖或启动服务。Git 仓库的网页预览可能只显示 HTML 源码。保留 `docs/`、`public/` 与 `release/press/` 的相对位置，源码和测试链接还需要其余项目文件。

![野渡 · 母狮和麦粒在狮穴前眺望猎场](release/press/lion.jpg)

| 想了解什么 | 对应记录 |
| --- | --- |
| 玩家怎么操作，每一步为什么有用 | [五条交互路线](docs/index.html#flow) · [游玩指南](docs/游玩指南.md) · [历版玩法笔记](docs/版本回顾.md) |
| 从玩法找到源码、状态和测试 | [信息架构](docs/index.html#logic) · [扩展说明](docs/扩展说明.md) |
| 从迁徙发展到多代生存的原因 | [设计沿革](docs/index.html#history) · [历代验证记录](docs/验证记录.md) |
| 画面、旁白与游戏实录 | [影音记录](docs/index.html#media) · [渡河实录](release/press/Crossing.mp4) · [美术与音频](design/README.md) |
| 发行、升级与回滚 | [开发交接](docs/index.html#dev) · [网站部署](site/README.md) · [渠道发行](docs/发行手册.md) |

## 从干净目录启动

在含 `package.json` 的目录运行。已验证 Node.js 22.15、npm 10.9 与 Python 3.10。Windows PowerShell 如限制脚本执行，可将 `npm` 换成 `npm.cmd`。

```sh
npm ci
npm run dev -- --port 5192 --strictPort
```

用支持 WebGL 2 的浏览器打开 [本机游戏](http://127.0.0.1:5192/)。这是游戏开发入口。要测试官网、反馈及版本更新，请使用下方的网页发行包。另开终端执行以下命令。

```sh
npm run typecheck
npm test
npm run build
```

| 目标 | 构建结果或入口 | 范围 |
| --- | --- | --- |
| 静态游戏、单文件 | `dist/`、`release/野渡.html` | 两支家族可继续多代，另有五章迁徙 |
| 官网试玩 | `publish/Wildbound-Web-2.7.0.zip` | 自由生存到各自首次交班，可导出。五章迁徙、双向迁居、反馈与更新 |
| 完整网页版 | `npm run build:web -- --full` 生成 `-Full.zip` | 含官网和多代续玩，准备发布时需对该包单独验收 |
| 其他平台 | `platforms/` 及 `scripts/` | Windows 依赖 WebView2。微信与抖音小游戏保留五章迁徙。Steam 尚未接入云存档 |

## 重建与验证网站

网页构建调用 Python 生成字体子集，浏览器验证使用 Playwright。默认在 `publish/` 生成 ZIP、摘要、候选目录和本机验证结果。若设置 `WB_OUTPUT`，构建与验证应指向同一目录，路径中避开 `checks`、`data`、`node_modules`、`.git` 这些打包脚本排除的目录名。

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium
npm run build:web
npm run test:web
python scripts/handbook-check.py
```

网页测试解压上一次构建的 ZIP 并启动临时本地服务。没有 Windows 运行库时，跨版本导入测试使用浏览器加载完整游戏，原生 WebView2 单独跳过。手册检查只读取本地文件，无需构建网站。

将网页 ZIP 解压到空目录，在包含 `server.mjs` 的目录运行 `node server.mjs`，默认访问 [本机官网](http://127.0.0.1:8080/)、[试玩](http://127.0.0.1:8080/play/)、[进度管理](http://127.0.0.1:8080/play/#saves) 和 [反馈](http://127.0.0.1:8080/#feedback)。公网环境与备份按[网站部署手册](site/README.md)配置。**仅部署生成的发行包**，不要将开发目录当网站根目录。

## 接手与提交清单

- **玩法**。`src/main.ts` 进入游戏，`src/free/` 管理自由生存，`src/session.ts` 和 `src/core/` 管理迁徙，`src/data/` 定义章节。修改玩法时同步维护 `tests/` 里对应的用例。
- **数据**。四项玩家进度保存在当前浏览器，切换域名或设备前先导出。避免改变 `src/platform/vault.ts` 里的旧键，升级兼容性需要同时验证 `portable.ts`、`migration.ts` 和 `src/free/save.ts`。服务器 SQLite 保存反馈，不提供玩家云存档。当前没有渠道转化或次日留存报表。
- **发行**。更新 `package.json` 版本时核对 `package-lock.json` 与 `site/notes.json` 首条记录。在主菜单选择更新。上线前保留旧发行包、持久数据和反馈库备份。
- **必要文件**。保留源码、测试、脚本、锁文件、平台文件、`public/`、`site/`、`design/`、`docs/` 以及 `episodes/Wildbound/` 的制作说明和脚本。网页构建还必须有 `release/press/` 下的 `opening.jpg`、`lion.jpg`、`cross-croc.jpg` 和 `Crossing.mp4`。若上级规则忽略整个 `release/`，先检查这四项是否实际进入提交。
- **留在本地**。排除构建产物、其他作品、第三方工具缓存、`node_modules/`、`checks/`、`publish/`、私有交接资料、实际环境变量、数据库、反馈导出和玩家档案。只保留不含私密值的 `site/.env.example`。在新目录复验，避免本机已有文件掩盖缺失依赖。

## 维护这份档案

- `docs/index.html` 记录设计取舍、系统边界和开发步骤。`docs/fieldbook/book.js` 中的 `walks` 关联画面、操作、结果和文件，`modules` 维护功能到代码的索引。手册使用普通脚本，避免浏览器直接打开时依赖网络请求。
- `docs/fieldbook/media/` 保存精选实机及网站验收截图。原画与原声复用 `public/`，录屏与三张实机截图复用网页构建输入。手册不进入玩家发行包。

## v2.7.0 复验记录

| 环节 | 本轮结果 |
| --- | --- |
| 干净目录 | 按锁文件安装成功，类型检查通过，285 项自动测试通过。静态站与离线单文件构建完成。Vite 提示主脚本体积较大。 |
| 网页试玩包与完整版 | 分别从 ZIP 启动本地服务。官网、实机播放、进入地图、离线重开、玩家反馈、并发写入保护、版本切换和数据保留均通过。 |
| 存档迁移 | 初次复验发现无历史测试档时，直接修改代数会造成生态与章节不一致。改用游戏交班函数 `inherit` 生成第二代样本后，四项进度导入导出、异常档恢复与错误校验值拒绝均通过。 |
| 离线手册 | 在 320、390、768、1024、1440 像素宽度下检查布局，遍历 21 个交互步骤，并验证本地图片、视频、音频和代码链接。 |

跨版本验证用浏览器模拟完整客户端。未重测原生 WebView2、第三方平台和生产服务器。后续优先实测首屏加载、第一餐、找到渡口和隔日续玩，自动化的多代记录不能证明真实玩家留存。

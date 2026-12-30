# 野渡 · 网页版上线指南

请部署 Wildbound-Web 发行包。根网址打开中文官网，`/play/` 直接试玩，`/play/#saves` 打开存档面板，`/#feedback` 打开反馈。默认试玩版开放角马与母狮各自首次交班、草原和湿地双向迁居及五章迁徙。只有标记 Full 的包在网页开放多代续玩。

## 本机先跑一次

解压至空目录，保留目录结构和隐藏文件。在包含 server.mjs 的目录运行下列命令。建议 Node.js 24，已兼容 22.15，使用内置 SQLite，无需 npm install。Windows 也可以双击 start.cmd。

```sh
node --version
node server.mjs
```

打开 [官网](http://127.0.0.1:8080/) 和 [健康检查](http://127.0.0.1:8080/healthz)。SQLite 实验提示不影响启动。默认监听本机 8080，默认写入同目录下的 data/letters.sqlite。直接双击 HTML 或仅上传 public 目录无法接收反馈。

## 公网部署

使用独立域名的根路径，全程 HTTPS，保持玩家入口的协议、域名和端口稳定。浏览器按来源隔离进度，在本机、测试域名和正式服之间切换前请先导出。每个站点使用一个服务进程和本地持久盘。发行包不含域名、证书、运营方身份信息或密钥。

### 方案一 · 带 Docker Compose 的服务器

把域名解析到服务器，开放 TCP 80 和 443。在解压目录从 .env.example 创建 .env，修改 DOMAIN 为实际域名，PUBLIC_ORIGIN 为带 https 的完整来源。检查旧的 .env 后再操作。使用内置 Caddy 时保留 TRUST_PROXY=1。

```sh
cp -n .env.example .env
# 编辑 .env 并保存
docker compose --profile https config --quiet
docker compose --profile https up -d --build
docker compose --profile https ps
docker compose --profile https logs --tail 50 game edge
```

Caddy 申请证书并转发至 game。若已有 HTTPS 网关，使用 `docker compose up -d --build game`，从网关把所有路径转到 127.0.0.1:8080。代理需传入实际 Host、覆盖客户端传来的 X-Forwarded-For，只在后端仅能通过可信代理到达时设置 TRUST_PROXY=1。PORT 用于调整宿主机监听端口。不要公开 8080 或数据目录。

### 方案二 · Node 服务和已有 HTTPS 网关

以下是 Linux 上的运行示例。用低权限服务账号，预先授予这个账号对专用持久目录的读写权限。进程管理器中使用相同的工作目录和环境变量并启用异常重启。直接运行 Node 时需显式设置环境变量，.env 仅供 Compose 自动读取。

```sh
export HOST=127.0.0.1 PORT=8080
export PUBLIC_ORIGIN=https://game.example.com
export DATA_DIR=/var/lib/wildbound
export TRUST_PROXY=1
node server.mjs
```

把 game.example.com 改为你的域名。网关配置可采用以下 Caddy 示例。

```
game.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

静态资源和 API 一起反代，保留视频 Range、ETag 和 Cache-Control。不要将 404 改写成首页。不要对 HTML、脚本、音频做二次压缩以外的内容改写，游戏文件的字节校验需通过。若使用 CDN，让版本清单、入口 HTML、sw.js、/healthz 和 /api/* 直接回源。首发前核对运营主体、隐私说明、素材授权和目标地区的发布要求，按实际托管环境补充联络方式。

## 验收

1. 检查 `/healthz` 的 ok 为 true，`/version.json` 包含 version、edition、build、gameBuild。首页可播放实机视频，手机能点击开始试玩。
2. 进入角马家族，移动后暂停并返回主菜单。刷新页面，确认同一位置能继续。导出一次全部进度，在独立浏览器中预览导入并确认恢复。
3. 支持 Service Worker 的浏览器首次完整缓存后，可以断网直接重开 `/play/`。官网、视频和反馈提交需要网络。浏览器可能回收离线缓存。
4. 反馈区提交试用意见，抄下 WD- 开头的回执，到服务器控制台检查。重启服务再查一次，确认数据目录已持久化。

## 管理反馈

只提供服务器本地管理命令。与服务使用同一 DATA_DIR。Compose 下将每条命令前加 `docker compose exec -T game`。list 默认列出最近 100 条新反馈。set 接受 new、open、done。用实际回执代替示例编号。

```sh
node feedback.mjs list new
node feedback.mjs list all
node feedback.mjs set WD-0123456789AB open
node feedback.mjs set WD-0123456789AB done
node feedback.mjs export
node feedback.mjs backup /private/letters-20261229.sqlite
```

export 向标准输出写逐行 JSON。backup 目标必须是私有目录下尚不存在的文件。容器只有数据卷可写，推荐先写卷再复制到私有备份目录。

```sh
docker compose exec -T game node feedback.mjs backup /var/lib/wildbound/before-upgrade.sqlite
docker compose cp game:/var/lib/wildbound/before-upgrade.sqlite ./before-upgrade.sqlite
```

每次取新的文件名，及时转存到限制访问的备份位置。恢复时先停止服务，另存当前数据库及其 WAL、SHM，再把快照放到独立空数据目录并命名 letters.sqlite，核对服务账号权限后切换目录、启动并检查回执。不要把运行中单独复制的 .sqlite 当作完整备份。

反馈需要玩家勾选同意，正文 5 到 1000 字符，每个来源地址每 10 分钟最多 6 条新反馈，超限后提示重试。请求编号用于去重，断网草稿保存在浏览器，联网后由玩家再次提交。应用按 90 天保留期在启动及运行中定期清理反馈，运维方也需按期处理导出文件、备份和网关日志。数据库不接收家族存档，不提供公网读取接口。

## 升级和回退

1. 先备份数据库，保留旧发行包和部署配置。把新包完整解压到新目录，使用原来的 .env、项目名 wildbound 和数据卷。Node 直跑请沿用原来的 DATA_DIR 绝对路径。避免在运行目录逐个覆盖文件。
2. 用相同的 Compose 命令重新构建启动，或由进程管理器整体切换到新目录。验证版本、现有反馈及实际试玩。保留 letters 和证书卷，不要执行移除卷的命令。
3. 官网可点「检查更新」。游戏后台校验新资源，失败时继续保留正在使用的缓存。对局不会自动刷新。回主菜单后点击更新，关闭同一站点的其他游戏页并确认。全部关页后，下次启动也可激活已就绪的版本。
4. 发布异常时，重新启动旧包并核对健康检查。玩家已保存的本机进度不会随服务器一起回退。若老版本无法读取新格式，保留异常原件并等待兼容版本，避免重开覆盖。

## 进度保护与后续 Steam 迁移

游戏进度保存在本机浏览器。无痕模式、清除站点数据和浏览器回收都可能造成丢失。主菜单「存档与迁移」可查看最近保存、定时备份和家族重要节点。主档损坏时停止覆盖，先下载异常原件，再选一份备份预览恢复。两个窗口冲突时先在暂停菜单导出当前家族，关掉旧窗口再刷新。

通过「导出全部进度」将角马、母狮、迁徙手记与设置及中途断点写入一个 JSON。只打包有效的当前记录，历史备份和异常原件留在原设备。迁入目标使用「导入存档」，逐项核对代数与进度再确认。旧版单项 JSON 也能导入。导入手记时如果没有配套断点，会先备份并退出原断点。试玩版对超过首代的已有家族保留导出和重开入口，兼容完整版可从交班处继续。

配套 Windows 验证包面向 x64 和 WebView2，解压后运行 Wildbound.exe。与未来 Steam 客户端共用的交换格式为 wildbound-family、schema 1，payload 是 UTF-8 JSON 字符串，sha256 是该字符串原始字节的 SHA-256 小写十六进制值。校验用于发现文件损坏。Steam 接入时沿用导入器与版本迁移测试，另行接入云同步和冲突选择。此包没有 Steam 账号绑定、Steam Cloud 或跨设备自动同步。

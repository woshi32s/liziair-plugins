# LIZI Air · 官方扩展与全量热更新仓库 (`liziair-plugins`)

本仓库为 [LIZI Air 粒子播放器](https://github.com/woshi32s/liziair)（Windows 桌面端 & Android 安卓端共用）提供：
1. **按需安装的插件扩展**（`tools/` 工具插件与 `stages/` 视觉形态插件）；
2. **全模块在线热更新（OTA）**（覆盖核心界面热补丁、视觉形态、「更多」全部工具、独立 UI/音效/皮肤模块、在线音源边车适配脚本），客户端默认通过 **jsDelivr / Fastly CDN / GitHub Raw** 多线拉取，并执行 **SHA-256 完整性校验 + 版本门控 + 核心界面 8 秒启动自检自动回滚**。

## 收录的热更新分区（23 个模块）

| 分区 (`scope`) | 包含内容 | 说明 |
|---|---|---|
| `core` | `core-shell`（主界面、液态栏、播放器核心与样式） | 含 `minAppVersion` 门控与 8 秒启动健康握手，异常自动回滚内置版 |
| `stages` | `stage-715-handwriting` 等视觉形态 | 支持随时通过 `--add-stage` 纳入任意新/改形态 |
| `tools` | 「更多」全部 11 个内置工具模块 | 视频导出、去人声、破环解压、空间音频、壁纸、锦标赛、扩展中心、工坊、DJ、专辑页、歌单迁移 |
| `ui` | 音质音效、播放条组件、主题皮肤、大厅动效与白噪音 | 模块化前端独立热更 |
| `services` | QQ / 网易云 / 酷狗 / 汽水 / 波点 / 酷我 音源适配脚本 | 通过 ESM 热加载器无感替换并自动重启对应边车，崩溃自动回滚 |

> **Android 适配**：安卓端与桌面端共用本仓库，无需单独维护两份文件；安卓本地服务端在分发被热更覆盖的 `index.html`、`stages/*.html`、`app.js` 时，会自动保留 1280 固定视口、触屏命中区、系统返回键与防选字补丁，并自动屏蔽仅限桌面端的模块（如动态壁纸）。

## 开发者一键发布热更新

修改主仓库 `E:\DSHdesktop\work\music-player` 里的任意代码后，在本仓库根目录运行：

```bash
# 1. 自动同步变动文件、重算 SHA-256 并递增有变更模块的补丁版本号
node sync-modules.mjs

# 可选：将任意视觉形态纳入热更新清单
node sync-modules.mjs --add-stage 542-glass.html

# 2. 推送到 GitHub，用户端在「设置 → 在线热更新」或「更多」点检查更新即可生效
git add -A && git commit -m "hotfix: update modules" && git push
```

## 开源许可

本仓库内扩展与热更模块遵循与主程序一致的 **GNU AGPL-3.0** 协议。

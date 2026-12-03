# LIZI Air · 官方扩展组件仓库 (`liziair-plugins`)

本仓库为 [LIZI Air 粒子播放器](https://github.com/woshi32s/liziair) 提供按需下载的工具插件与全屏视觉形态扩展，客户端默认通过 **jsDelivr / Fastly CDN / GitHub Raw** 多线拉取，并执行 **SHA-256 完整性校验**。

## 当前收录扩展

| ID | 名称 | 类型 | 宿主模式 | 说明 |
|---|---|---|---|---|
| `lyric-card` | 歌词卡片 | 工具 (`tool`) | `bridge`（联动播放器） | 点选当前曲目歌词生成 1080×1350 极简排版 PNG 歌词卡片 |
| `prism-horizon` | 棱镜地平线 | 视觉形态 (`stage`) | `stage` | 极简建筑感棱镜折射光带舞台，响应音频三频与鼓点脉冲 |

## 目录结构

```text
.
├── registry.json                  # 扩展总清单（含相对路径与 SHA-256）
├── tools/<id>/index.html          # 工具扩展入口（支持单 HTML 或 .zip 包）
└── stages/<id>/index.html         # 视觉形态入口（遵循 __c100 舞台协议）
```

## 客户端使用方式

LIZI Air 已默认绑定本仓库 `woshi32s/liziair-plugins`（分支 `main`，优先国内镜像）。
打开应用内 **「更多」** 页面右侧即可直接刷新目录并一键安装或卸载；也支持在「源」抽屉中切换任意第三方 GitHub 仓库或自定义代理前缀。

## 开源许可

本仓库内扩展遵循与主程序一致的 **GNU AGPL-3.0** 协议。

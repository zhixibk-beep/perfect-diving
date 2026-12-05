# 完美跳水 · 微信小游戏工程

本目录是网页版 v9.1 的微信小游戏移植。网页原版 `index.html` / `v91_index.html` 不会被改动。首版是单机 30 关，无排行榜。

## Andy 需要替换的 AppID

打开 **`project.config.json`**，把里面的：

```json
"appid": "touristappid"
```

换成你在微信公众平台看到的小游戏 AppID（开发管理 → 开发设置）。`touristappid` 只是开发者工具的游客占位，不能用来上传和提审。

用微信开发者工具「导入项目」，选「小游戏」，目录选本文件夹（`wx_port/`，不要选整个 `diving-game/`）。

## 2026-11-24 真机预览修复（需再扫码确认）

针对真机日志：

- `ReferenceError: performance is not defined`（画角色时）
- 读 `audio/entry_*.mp3` 时 `readFileSync` 报 `not node js file system`

已改为统一走 `platform.now()`（没有 `performance` 时用 `Date.now()`，单位仍是毫秒），包内音效改为优先异步 `readFile`。绘制出错时会继续申请下一帧，并弹出/画出错误原文，避免再静默黑屏。

浏览器模拟通过不能代替真机。请重新导入本目录或解压后的修复包，编译后点「预览」，手机扫码再看：首页是否有角色和按钮，点一下是否仍有背景音乐，入水是否有音效。

## 2026-11-24 设置齿轮

设置按钮是深色矢量齿轮、白色实心底。位置按 `wx.getMenuButtonBoundingClientRect` 换算，放在微信胶囊正下方偏左（关卡信息条右侧、温度计上方），跳水过程中也会显示。点齿轮只打开设置，点其他地方仍是起跳或翻腾。颁奖动画结束前不显示，避免挡住演出。请把 AppID 换成自己的后再预览确认。

## 范围

已有完整 Canvas 菜单、选关、引导、结果卡、本地每日挑战、通关颁奖、音乐/音效开关。广告未接入。

`devshim/` 只用于在普通浏览器里模拟 `wx.*` 做验证，**不要打进代码包**（已在 `project.config.json` 的 packOptions.ignore 里排除）。`shots/` 同样排除。

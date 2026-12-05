# 完美跳水 · Perfect Diving

一点起跳，完美入水。  
One tap. One perfect dive.

作者 **Andy**（[zhixibk-beep](https://github.com/zhixibk-beep)），中国独立开发者。  
By **Andy** ([zhixibk-beep](https://github.com/zhixibk-beep)), a Chinese indie developer.

《完美跳水》是一款只用点击的跳水游戏。2026-11-29 以微信小游戏上线；在微信里搜索「完美跳水」即可游玩。本仓库公开当前正式网页版、微信小游戏工程和设计记录，方便不使用微信的审阅者了解项目，也可以在电脑浏览器里直接试玩。

Perfect Diving is a tap-only diving game. It launched as a WeChat mini game on 2026-11-29. Inside WeChat, search 「完美跳水」. This repository publishes the current official web build, the WeChat mini game project, and the design notes, so reviewers who do not use WeChat can understand the game and play the web build on a desktop browser.

## 画面 / Screenshots

对照图来自 [`docs/art_brief_refs/`](docs/art_brief_refs/)，用来说明当前画面。  
Reference shots from [`docs/art_brief_refs/`](docs/art_brief_refs/), showing the current game.

![主菜单：四步点击说明、开始闯关与每日挑战。Main menu with the four-tap guide, campaign start, and daily challenge.](docs/art_brief_refs/01_menu_v91.png)

![第 1 关抱膝翻腾。Level 1, tucked somersault.](docs/art_brief_refs/05_pose_tuck.png)

![结果卡：10.0 / 10，五星，完美。Result card: 10.0 / 10, five stars, perfect.](docs/art_brief_refs/07_result_card_v9.png)

## 中文

### 这是什么

单机，离线可玩。没有内购。广告尚未接入。

共 30 关。每关按完成度打分，满分 10 分：

| 分数 | 评价 | 星星 |
| --- | --- | --- |
| 6 | 过关 | 3 星 |
| 8 | 良好 | 4 星 |
| 10 | 完美 | 5 星 |

未满 6 分不能解锁下一关。每一关开始前会先播放一遍示范。关卡对应真实跳水动作代码（例如第 1 关 **101C** 向前翻腾半周抱膝），从基础向前翻腾进阶到向后翻腾和转体。

网页版 v9.1 的「每日挑战」和排行榜使用浏览器本地的演示数据，界面标有「演示数据」，不连接服务器。微信小游戏版保留本地每日挑战，不包含排行榜。

### 操作

只用点击。在电脑上用鼠标单击。没有力度条，也没有摇杆。

1. 点一下：起跳。
2. 再点一下：抱膝或屈体，快速翻腾。
3. 再点一下：打开身体，转速变慢，尽量垂直入水。
4. 转体关卡：打开后再点一下，在入水前完成转体。

打开太早或太晚，入水角度偏差会变大，分数随之下降。右上角齿轮可以开关音乐和音效。浏览器会在第一次点击之后才开始播放声音。

### 在浏览器里试玩

当前正式网页版是 **v9.1**，即仓库根目录的 [`index.html`](index.html)。它是一个自包含的单文件。

在 GitHub 网页上打开 `index.html` 只会看到源码。请克隆或下载本仓库，用桌面版 **Chrome** 或 **Edge** 打开本地的 `index.html`。不需要安装依赖，也不需要本地服务器。

[`tutorial_l3_demo.html`](tutorial_l3_demo.html) 是**非正式**教学演示（手指提示和小教练对话框），标题为「教学引导 Demo」。它还没有进入正式包。

### 打开微信小游戏工程

1. 打开微信开发者工具。
2. 导入项目，类型选择「小游戏」，目录选择本仓库的 [`wx_port/`](wx_port/)（选择这一层，不要选整个仓库）。
3. AppID 保持 [`wx_port/project.config.json`](wx_port/project.config.json) 里的 `touristappid`。这是游客占位，只用于本地预览，不能用来上传或提审。

`wx_port/devshim/` 是在普通浏览器里模拟 `wx.*` 的开发替身。它已经写在 `project.config.json` 的 `packOptions.ignore` 里，打包时不会进入微信代码包，请保留在仓库中。

### 仓库内容

| 路径 | 内容 |
| --- | --- |
| `index.html` | 可玩网页版 v9.1 |
| `tutorial_l3_demo.html` | 非正式教学演示 |
| `wx_port/` | 微信小游戏移植（v9.1） |
| `docs/` | 设计决策记录、美术说明、对照截图 |
| `branding/` | 图标和商店封面 |
| `art/` | 风格帧和教学手指图 |
| `sfx_samples/` | 入水音效。游戏里使用的片段在 `sfx_samples/game/`，来源为 CC0 |

作者尚未为本仓库选择许可证。

## English

### What it is

Single-player and offline. There are no in-app purchases. Ads are not integrated yet.

There are 30 levels. Each dive is scored out of 10:

| Score | Result | Stars |
| --- | --- | --- |
| 6 | Pass | 3 stars |
| 8 | Good | 4 stars |
| 10 | Perfect | 5 stars |

A score under 6 does not unlock the next level. Each level plays a demonstration before you attempt it. Levels use real dive codes (level 1 is **101C**, a forward half-somersault tuck) and progress from basic forward somersaults to backward somersaults and twists.

In the web build (v9.1), Daily Challenge and the leaderboard use demo data stored in the browser. The board is labeled as demo data and does not contact a server. The WeChat mini game keeps a local daily challenge and does not include a leaderboard.

### Controls

Tap only. On a computer, click. There is no power bar and no joystick.

1. Tap once to take off.
2. Tap again to tuck or pike and somersault quickly.
3. Tap again to open the body, slow the rotation, and enter the water as vertically as you can.
4. On twist levels, tap once more after opening, and finish the twist before entry.

Opening too early or too late increases the entry-angle error and lowers the score. The gear at the top right toggles music and sound effects. The browser starts audio after the first click.

### Play in a browser

The current official web version is **v9.1**: [`index.html`](index.html) at the repository root. It is one self-contained file.

Opening `index.html` on the GitHub website shows the source. Clone or download the repository and open the local file in desktop **Chrome** or **Edge**. No install and no local server are required.

[`tutorial_l3_demo.html`](tutorial_l3_demo.html) is an **unofficial** tutorial demo (finger prompt and a small coach). Its title is 「教学引导 Demo」. It is not part of the official package yet.

### Open the WeChat mini game project

1. Open WeChat DevTools.
2. Import a project, choose mini game, and select [`wx_port/`](wx_port/) in this repository (that folder, not the repository root).
3. Leave the AppID as `touristappid` in [`wx_port/project.config.json`](wx_port/project.config.json). It is a tourist placeholder for local preview only. It cannot be used to upload or submit the game for review.

`wx_port/devshim/` is a browser mock of `wx.*`. `project.config.json` lists it under `packOptions.ignore`, so it stays out of the WeChat package. It remains in the repository on purpose.

### Repository layout

| Path | Contents |
| --- | --- |
| `index.html` | Playable web build, v9.1 |
| `tutorial_l3_demo.html` | Unofficial tutorial demo |
| `wx_port/` | WeChat mini game port of v9.1 |
| `docs/` | Design-decision logs, art brief, and reference screenshots |
| `branding/` | Icons and store cover images |
| `art/` | Style frames and the tutorial finger graphic |
| `sfx_samples/` | Entry splash sounds. The clips used in game are in `sfx_samples/game/` and come from CC0 sources |

The author has not chosen a license for this repository.

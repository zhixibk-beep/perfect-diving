# 《完美跳水》v9.1：网页版 → 微信小游戏改造方案

- 日期：2026-11-12（Asia/Shanghai）
- 依据：`/workspace/diving-game/index.html`（与 `v91_index.html` 完全相同，约 122KB 单文件）、`DECISIONS_v9.md`、`v9src/`（仅部分拆分，且 `core.js` 的每日选题仍是旧规则，**以 index.html 为准**）
- 范围：只写方案，不改游戏代码，不上传，不注册，不提交任何材料
- 首版原则（Andy 2026-11-12 决定）：**只做单机**。好友榜、全服榜都不做；演示排行榜数据整块移除；不预留开放数据域，不预留云函数。只保留本地存储的个人最佳。每日挑战本身保留（本地计分）。结果卡去掉排名和排行榜按钮。情况二：只广告、不内购。流畅优先，发版前必须真机测帧率。改代码前先等确认。

---

## 0. 结论先行

能改，但不是把现在的 `index.html` 直接丢进微信开发者工具。微信小游戏没有 HTML/DOM/CSS，现有 7 个菜单/弹层、30 个关卡格子、结果卡、设置开关全部要改成 Canvas 自绘，再换掉存储、触摸、音频、窗口尺寸这些浏览器接口。

玩法核心可以基本沿用：点击起跳/抱膝或屈体/打开/转体、30 关、关前示范和提示、10 分制、每日挑战（第 11–30 关、北京时间选题、100 分制、本地最高分）、入水两档音效、通关颁奖。这些逻辑本身不依赖 DOM。

改造量主要在界面层，不是物理层。估计大约 **40–60 小时**（约 8–12 个工作轮次），是粗估，不是报价。包体预计远小于主包 4MB，不必分包。

首版砍掉：全部排行榜（演示数据、全服榜、好友榜、开放数据域、云函数）、网址测试入口、面向玩家的「原型 v9.1」字样。广告只预留开关，默认关闭。

---

## 1. 现状盘点（只读代码）

可玩版是单文件：约 7.4KB CSS + 约 150 行 HTML + 约 1264 行 JS。没有外部图片。场景、角色、HUD、颁奖、旗帜全部用 Canvas 2D 画。背景和国旗用离屏 canvas 缓存（`document.createElement('canvas')`）。

HTML 层（必须改成自绘）一共这些界面：

| 界面 | DOM id | 作用 |
|---|---|---|
| 主菜单 | `ovMenu` | 标题、操作说明、开始闯关、每日挑战、进度、倒计时、通关后「颁奖仪式」 |
| 关卡选择 | `ovLevels` | 5×6 格子、锁/星/动作代码、重置进度、每日挑战入口 |
| 关前引导 | `ovGuide` | 示范结束后的动作说明、最佳成绩、开始/再看示范 |
| 每日介绍 | `ovDaily` | 今日题目、今日最佳、已挑战次数；**现有「全服排名」和「排行榜」按钮首版去掉** |
| 排行榜 | `ovLB` | 全服/好友、演示数据标签、列表滚动；**首版整块删除** |
| 结果卡 | `ovResult` | 闯关 10 分制结果，或每日 100 分制结果；**每日卡去掉排名和排行榜按钮** |
| 颁奖条 | `ovCer` | 通关动画底部：返回菜单 / 再看一次 |
| 设置 | `btnGear` + `ovSettings` | 背景音乐、音效开关 |

本地存储三个键：

- `diving_v4_progress`：解锁关、每关星星和最佳、是否通关；兼容旧键 `diving_v2_progress`
- `diving_v3_settings`：音乐/音效布尔值
- `pd_daily_v1`：按北京时间日期存每日最佳，只留最近 30 天；同分不覆盖更早的达成时间

音频：BGM 和绝大多数音效是 Web Audio 合成（振荡器、噪声缓冲、滤波器）。入水有两段内嵌 Base64 MP3：`entry_good` 4222 字节、`entry_bad` 12581 字节，与 `sfx_samples/game/` 中文件一致（CC0）。首次点击后才 `audioInit`（浏览器自动播放限制）。切到后台会挂起上下文。

每日选题（v9.1，以 index.html 为准，不要用 `v9src/core.js` 里旧的 `% 30`）：

- `DAILY_FROM = 10`，`dailyPick = 10 + hash % 20`，即第 11–30 关
- 日期用北京时间（UTC+8 手动换算，不看手机时区）
- 不和前 3 天重复

画布：`DPR = min(devicePixelRatio, 1.5)`，逻辑尺寸用 `window.innerWidth/innerHeight`。主循环 `requestAnimationFrame(loop)`。玩法点击在 canvas 的 `pointerdown` 上，**不依赖点击坐标**（点哪里都算一次操作）。菜单点击全部绑在 DOM 按钮上。

测试入口（上线包要关掉）：`?daily=1`、`?lb=1`、`?ceremony=1`、`?fps=1` 或 `#fps`，以及 `window.__T`（含 `daily`、`lb`、`setNow`、`dailyClear` 等）。

网页版帧率记录在 `fps_v91.json`（软件渲染、桌面环境）：普通关、每日挑战平均约 60，最低帧率约 58–60。**这不能代替微信真机实测，方案里不把它当作上线依据。**

---

## 2. 浏览器依赖与小游戏替换

官方总目录：<https://developers.weixin.qq.com/minigame/dev/api/>  
适配建议集中在一个 `js/platform.js`，游戏逻辑尽量不直接写 `wx.*`。

### 2.1 画布与尺寸

| 现有写法 | 小游戏替换 | 文档 |
|---|---|---|
| `<canvas id="c">` + `document.getElementById('c')` | 第一次调用 `wx.createCanvas()`，得到上屏画布 | <https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html> |
| `cv.getContext('2d')` | 同样 `getContext('2d')` | 同上；Canvas 对象：<https://developers.weixin.qq.com/minigame/dev/api/render/canvas/Canvas.html> |
| `window.devicePixelRatio`、`innerWidth/innerHeight` | `wx.getWindowInfo()` 的 `pixelRatio`、`windowWidth`、`windowHeight`，并读 `safeArea`、`statusBarHeight`。基础库 ≥ 2.20.1。仍建议 `DPR = min(pixelRatio, 1.5)` | <https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getWindowInfo.html> |
| `cv.style.width/height` | 没有 CSS。只设 `canvas.width/height`（物理像素），绘制时 `setTransform(DPR,0,0,DPR,0,0)`，逻辑坐标仍用 W/H | — |
| `window.resize` | `wx.onWindowResize` | <https://developers.weixin.qq.com/minigame/dev/api/ui/window/wx.onWindowResize.html> |
| `document.createElement('canvas')`（`bakeBg`、`bakeFlag`） | 再次调用 `wx.createCanvas()`，得到离屏画布 | 官方说明：第一次是上屏，之后是离屏 |
| 设置按钮固定右上角 | 必须避开微信右上角胶囊：`wx.getMenuButtonBoundingClientRect()`，把齿轮放在胶囊左侧或下方，并加上 `safeArea` 边距 | <https://developers.weixin.qq.com/minigame/dev/api/ui/menu/wx.getMenuButtonBoundingClientRect.html> |

`wx.getSystemInfoSync` 仍能用，但官方已拆成 `getWindowInfo` / `getDeviceInfo` / `getAppBaseInfo`。新代码优先用拆分接口。

### 2.2 主循环

| 现有写法 | 小游戏替换 | 文档 |
|---|---|---|
| 全局 `requestAnimationFrame(loop)` | `canvas.requestAnimationFrame(loop)`，在回调末尾再请求下一帧；取消用 `canvas.cancelAnimationFrame` | <https://developers.weixin.qq.com/minigame/dev/api/render/canvas/Canvas.html> |
| `performance.now()` | 优先继续用；若某端没有，用 `Date.now()`。仅用于计时和帧率，不影响物理步进（物理用 loop 传入的时间差） | — |

### 2.3 事件

| 现有写法 | 小游戏替换 | 文档 |
|---|---|---|
| canvas `pointerdown` → 跳水点击 / 跳过颁奖 | `wx.onTouchStart`。玩法仍不看坐标，点屏幕即 `doTap`。有菜单打开时，先做按钮命中，不要漏到跳水 | <https://developers.weixin.qq.com/minigame/dev/guide/base-ability/interaction.html> 与 <https://developers.weixin.qq.com/minigame/dev/api/device/touch-event/wx.onTouchStart.html> |
| 菜单/按钮 `click`、`onclick` | 自绘按钮的矩形（或圆角）命中。触摸用 `clientX/clientY`（逻辑像素），对齐 W/H | 同上 |
| 关卡列表、长结果卡可能溢出 | 自写简单纵向滚动：`wx.onTouchMove` / `onTouchEnd`，只在卡片内容区生效；`touch-action` 等 CSS 无效 | 同上 |
| `keydown`（空格/回车） | 真机不需要。开发者工具里可选保留，正式包可去掉 | — |
| `contextmenu` 防右键 | 可去掉 | — |
| `confirm('确定要清除全部闯关进度吗？')` | `wx.showModal` | <https://developers.weixin.qq.com/minigame/dev/api/ui/interaction/wx.showModal.html> |

### 2.4 存储

| 现有写法 | 小游戏替换 | 文档 |
|---|---|---|
| `localStorage.getItem/setItem/removeItem` | `wx.getStorageSync` / `wx.setStorageSync` / `wx.removeStorageSync`。键名沿用现有三个，便于以后若要做网页存档对照。继续 try/catch | <https://developers.weixin.qq.com/minigame/dev/guide/base-ability/storage.html>、<https://developers.weixin.qq.com/minigame/dev/api/storage/wx.setStorageSync.html> |

官方：同一用户、同一小游戏本地缓存上限 10MB，按用户隔离。本游戏存档很小，远低于上限。用户删除小游戏或清理微信存储时，进度会丢，要能接受。

### 2.5 音频

| 现有写法 | 小游戏替换 | 文档 |
|---|---|---|
| `window.AudioContext \|\| webkitAudioContext` | **优先** `wx.createWebAudioContext()`（基础库 ≥ 2.19.0），以便沿用振荡器 BGM/音效和 `decodeAudioData` | <https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.createWebAudioContext.html>、<https://developers.weixin.qq.com/minigame/dev/guide/base-ability/audio.html> |
| 内嵌 Base64 MP3 + `atob` + `decodeAudioData` | 把两段 MP3 放到包内 `audio/entry_good.mp3`、`audio/entry_bad.mp3`，用 `wx.getFileSystemManager().readFile` 读 ArrayBuffer 再解码。不要用 `wx.request` 打网络 | 文件系统：<https://developers.weixin.qq.com/minigame/dev/api/file/wx.getFileSystemManager.html> |
| 页面 `visibilitychange` 时 suspend/resume | `wx.onHide` / `wx.onShow`；另监听 `wx.onAudioInterruptionBegin` / `onAudioInterruptionEnd`（来电等系统中断） | <https://developers.weixin.qq.com/minigame/dev/api/base/app/app-event/wx.onHide.html>、<https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.onAudioInterruptionBegin.html> |
| 浏览器「首次手势后才能出声」 | 小游戏规则不完全相同，但仍建议第一次触摸时再 `audioInit` / resume，避免部分机型无声 | — |

`wx.createInnerAudioContext` 只适合播现成文件，**代替不了**现在的合成 BGM 和起跳/翻腾/星星音效。只作为 WebAudio 不可用时的降级（那时将缺少大部分音效）。振荡器、滤波器在安卓/iOS 真机是否完整，**需真机核实**（见第 11 节）。

设置文案「声音会在你第一次点击屏幕后开始（浏览器规定）」要改成符合小游戏的表述，或拿掉这句。

### 2.6 字体、资源、日期、测试入口

| 现有写法 | 小游戏替换 |
|---|---|
| CSS `font-family: -apple-system, "PingFang SC", ...` | CSS 全部失效。见第 4 节 |
| Canvas `txt()` 已写了 PingFang / YaHei / Noto / sans-serif | 继续用类似回退列表；先不打包完整中文字体 |
| 无外部图片加载 | 保持绘制，不必 `createImage`。图标在公众平台上传，不进代码包 |
| `Date.now()` + 手动 UTC+8（`BJ_OFF`） | **原样保留**。选题必须跟手机时区无关，不能改成 `toLocaleString` |
| `location.search`：`daily` / `lb` / `ceremony` / `fps` | 小游戏没有 URL 参数。调试改为 `js/debug.js` 里的开关（或开发者工具控制台调 `__T`）。**正式包关闭。** `?lb=1` 直接删除 |
| `window.__T` | 调试包可挂到 `GameGlobal.__T`，去掉 `eval`、去掉 `lb` / `lbData`。正式包不导出 |
| `document` / `window` / `innerHTML` / `createElement('div')` | 全部删除。界面改命令式绘制 + 命中 |

倒计时（距北京时间 0 点换题）可继续每秒改文案；跳水过程中菜单不可见，不必更新。过 0 点仍自动换题。

---

## 3. Canvas 自绘 UI：范围和工作量

这是改造里最大的一块。网页版用 DOM 吃到了排版、滚动、按钮点击、`hidden` 切换；小游戏里这些都要自己做。

建议做一个很薄的 UI 层（不要上大框架）：

- 控件：卡片底板、标题、正文、主/次/每日按钮、开关、简单列表/网格
- 状态：`menu` / `levels` / `guide` / `daily` / `run` / `result` / `ceremony` / `settings`（不再有 `lb`）
- 打开某个界面时构建一棵布局树（算好矩形），每帧只绘制当前树；触摸做命中。跳水过程中界面树为空，避免额外开销
- 内容超出卡片时，只在该卡片内滚动（关卡 30 格、结果卡带提示时，小屏可能不够高）

各屏工作量（粗估）：

1. **主菜单**：中等。说明列表、双按钮、进度和倒计时、通关后显示颁奖按钮
2. **关卡选择**：偏大。5 列网格、锁/当前关高亮、星级、重置确认
3. **关前引导 + 每日介绍**：中等。介绍卡去掉「全服排名」「🏅 排行榜」，保留今日最佳、已挑战次数、开始/再看示范/返回、倒计时
4. **结果卡（闯关）**：中等。分数、星、分项、提示、解锁文案、再试/下一关/示范/列表；第 30 关通关后的颁奖按钮和自动进入颁奖，逻辑沿用
5. **结果卡（每日）**：中等，但要改文案结构。保留本次得分、今日最佳（刷新时「🎉 刷新今日最佳！」）、已挑战次数、分项和失误提示、「继续加油」紫色 `#7b61e8`（低于 60 分）。按钮只留：再来一次、看示范、返回首页。**不要排名，不要排行榜按钮**
6. **设置**：小。两个开关 + 关闭。齿轮避开胶囊和刘海
7. **颁奖底栏**：小。动画本身已是 Canvas，只要把底栏按钮画出来
8. **可选启动页**：小。全文《健康游戏忠告》（见第 8 节）

视觉尽量靠近现有配色和圆角卡片，不借这次改版重做美术。

---

## 4. 中文字体

HUD 和颁奖已经在 Canvas 上画中文；菜单改自绘后，所有字都走 `fillText` / `strokeText` / `measureText`。

首版策略：

1. 使用 `'sans-serif'`，并保留 `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC"` 作为尝试列表
2. **先不打包**完整思源黑体等 CJK 字体。完整字体往往数 MB，容易逼近或超过主包 4MB，也没必要为了菜单去分包
3. 若安卓真机缺字、方块字或回落成难看的点阵，再用 `wx.loadFont` 加载一个**子集 TTF**（仅游戏用到的汉字、数字、标点），见 <https://developers.weixin.qq.com/minigame/dev/api/render/font/wx.loadFont.html>。`ttf` 在代码包白名单内

系统默认中文在安卓微信 Canvas 上的效果，**需真机核实**。

---

## 5. 目标工程结构、横竖屏、包体

建议新目录（得到确认后再建，不改现有网页文件），例如 `/workspace/diving-game/wx_game/`：

```
wx_game/
  game.js                  # 入口：创建画布、尺寸、触摸、生命周期、启动主循环
  game.json
  project.config.json      # Andy 填 appid；compileType 为 game
  js/
    platform.js            # 存储、窗口、模态框、文件系统的 wx 封装
    audio.js               # WebAudio 初始化、BGM/音效、入水样本、中断恢复
    storage.js             # 进度、设置、每日个人最佳
    input.js               # 触摸分发：UI 命中 vs 跳水点击
    ui.js                  # 自绘菜单/格子/引导/结果/设置/启动页
    daily.js               # 北京时间、选题（v9.1 规则）、本地最佳；无排行榜
    physics.js             # 关卡数据、物理、评分（从现有 JS 抽出，尽量少改）
    render.js              # 场景、角色、水花、HUD、颁奖
    ads.js                 # 仅占位，默认关闭（见第 7 节）
    debug.js               # 仅调试包：帧率条、__T；正式包不引入
  audio/
    entry_good.mp3
    entry_bad.mp3
```

模块用小游戏常用的 `require` / `module.exports`。不要把 `shots/`、旧版 html、mp4、`sfx_samples/src`、资质 PNG 打进代码包。

### 5.1 `game.json` 建议

```json
{
  "deviceOrientation": "portrait",
  "showStatusBar": false
}
```

依据：<https://developers.weixin.qq.com/minigame/dev/reference/configuration/app.html>

现有布局按竖屏手机做（网页测试常见 390×844），应锁竖屏，不随旋转。不要写 `openDataContext`，不要配 workers、分包、锁步。基础库建议 ≥ 2.20.1（覆盖 `createWebAudioContext` 和 `getWindowInfo`）。

### 5.2 包体

官方（文档最后编辑 2026-04-09）：代码包总计不超过 30MB，**主包不超过 4MB**，单个普通分包不限大小。  
来源：<https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html>  
分包说明：<https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html>

粗算首版主包（不打包字体）：JS 约 100–200KB（现有脚本约 103KB，加上 UI 自绘会变大，但仍是这一量级）+ 两段 MP3 约 17KB。**远小于 4MB，不必分包。** 开发者工具里若勾选预览放宽，那只影响预览，正式限制仍是 4MB。

注意：只有白名单后缀能上传；`md`、`html`、`py` 不要放进将要上传的工程。`mp3`、`js`、`json`、`ttf`、`png` 可以。

---

## 6. 排行榜：首版整块移除

按 Andy 决定执行，不再做「以后再接」的接口预留。

**要删掉的（网页版里已有）：**

- 整个 `ovLB` 界面：全服/好友标签、演示数据标记、列表、底部「我的排名」、去挑战/返回
- `LB` 对象及演示数据生成（约 1.4 万字符量级的逻辑，含假人数随时间增长）
- `LB.submit` / `fetchGlobal` / `fetchFriends`，以及注释里的云函数、`wx.setUserCloudStorage`、开放数据域方案
- `fillRank`、介绍卡和结果卡上的「全服排名」「好友榜名次」「查看排行榜 / 🏅 排行榜」
- `?lb=1` 和 `__T.lb` / `__T.lbData`
- `game.json` 不写 `openDataContext`，工程里不建开放数据域目录，不写云函数

**要保留的：**

- 每日挑战入口、北京时间选题、第 11–30 关、前 3 天不重复
- 100 分制（未取整的 10 分制 ×10，一位小数）
- 本地 `pd_daily_v1`：每日最高分、达成时间、挑战次数；同分不覆盖
- 每日挑战不改闯关进度和星星
- 介绍卡/结果卡展示本次得分、今日最佳、已挑战次数；刷新最佳时的提示
- 「继续加油」规则不变

本地写入改成同步函数即可（不必再包一层假的 Promise 提交）。原先「分数异常 / 提交太频繁」那套面向演示后端的拒收提示，首版可简化为只做本地合法范围检查（0–100），不再模拟网络失败。

这样首版不会被当成虚假排行榜，也不触发关系链/开放数据域相关的隐私声明。

---

## 7. 广告：预留位置，首版不启用

开通条件（满足任一即可），来源 <https://developers.weixin.qq.com/minigame/introduction/commercialization/ad/>：

1. 累计独立访客 UV > 500，且无刷粉、无严重违规（资格次日刷新）
2. 或：开通内置游戏圈并产生有效活跃，且发布官方帖 5 篇
3. 或：同公司主体下另有已开通并持续变现的小程序（个人开发者一般用不上）

接口（开通后再用）：

- 激励视频：`wx.createRewardedVideoAd` — <https://developers.weixin.qq.com/minigame/dev/api/ad/wx.createRewardedVideoAd.html>
- 插屏：`wx.createInterstitialAd` — <https://developers.weixin.qq.com/minigame/introduction/commercialization/ad/interstitial-ad.html>

**建议：** 在 `ads.js` 留一个总开关 `ADS_ENABLED = false`，以及两个空函数，例如「结果卡关闭后可插屏」「将来若要看示范/再跳一次的激励视频」。**首版不创建广告实例、不申请广告位、不在界面画广告按钮。** 流量主没开时调用广告 API 会失败，也没必要在审核包里出现广告。

若以后要开：插屏只放在一跳结束、玩家看完结果之后，不要打断跳水或颁奖；不要用广告锁关或锁每日挑战（情况二、体验优先）。具体点位届时再定，不在本方案展开。

---

## 8. 合规与审核（以官方文档为准）

版本审核步骤：<https://developers.weixin.qq.com/minigame/introduction/guide/bbsh>  
提审时要选引擎（本项目为自研 Canvas，选「其他 / 自研」之类，以后台当时选项为准）、完善隐私指引、完成适龄提示、填版本说明。审核通过后还须**小程序备案完成**才能发布。Andy 已提交备案，发布前要等管局通过并拿到备案号。提审时「苹果开发者账号」为必填，可填邮箱。

情况二资质（不开虚拟支付）仍按既有材料走：`filing/` 三份打印、签名、授权书与著作权自我声明还要捺印，再上传公众平台。游戏名必须是「完美跳水」，与主体信息一致。指引：<https://developers.weixin.qq.com/minigame/introduction/guide/zzsh-iaa.html>。本方案不代替后台核对。

### 8.1 用户隐私保护指引 — 需要配置，但首版可能是「承诺未处理」

依据：<https://developers.weixin.qq.com/minigame/introduction/guide/privacy.html>  
开发指南同文：<https://developers.weixin.qq.com/minigame/dev/guide/open-ability/privacy.html>

自查（按本方案的首版代码）：

- 不调用昵称头像、位置、好友关系、开放数据域、剪贴板、传感器等标准隐私 API
- 本地只存闯关进度、音效开关、每日分数，不含姓名、账号、手机号

官方：若自查没有处理用户个人信息，到「MP 设置 → 服务内容声明 → 用户隐私保护指引」**确认承诺未处理用户任何信息**，不必做游戏内授权弹窗。

**建议按「未处理个人信息」来准备**，由 Andy 在后台按当时选项勾选确认。若审核把「本地游戏存档」也算作需披露的自定义信息，再改成填写指引——这一点以提交时后台文案为准，方案不擅自写死。

### 8.2 健康游戏忠告 — 建议首版自绘一页

运营规范要求游戏开始前在显著位置全文登载：  
「抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。」  
来源：<https://developers.weixin.qq.com/minigame/product/>

适龄提示文档写：图标「固定展示在小游戏启动页《健康游戏忠告》右侧，不会遮挡游戏内容」。  
来源：<https://developers.weixin.qq.com/minigame/introduction/guide/slts.html>

这说明平台启动页会配合展示忠告和适龄图标。但官方没有另写一句「开发者因此可以不再自绘」。为降低因缺失忠告被拒的风险，**建议进入主菜单前自绘一页全文忠告，点一下（或约 2 秒后可点）再进菜单**。成本很低。若后来确认平台启动页已足够，再拿掉也不迟。  
「平台页是否已含全文、自绘是否重复」标为**未完全核实**。

### 8.3 适龄提示 — 必须在公众平台设置

入口：公众平台 → 设置 → 基础设置 → 基本信息 → 适龄提示，提交平台审核。  
文档：<https://developers.weixin.qq.com/minigame/introduction/guide/slts.html>

本游戏是卡通点击、无陌生人社交、无写实暴力，表面上接近文档里 8+ 的参考描述。**评级由 Andy 按指引自行判断并在后台提交，方案不代为选定。** 即便游戏内自己画了图标，仍必须在 MP 设置。

### 8.4 实名 / 防沉迷

不开虚拟支付时，平台统一协助接入中宣实名系统，开发者不必自己接接口。  
来源：<https://developers.weixin.qq.com/minigame/introduction/guide/zxbsm.html>（常见问题 1）

### 8.5 上架文案

菜单副标题里的「原型 v9.1」建议在小游戏版去掉。简介可用 `branding/intro.md` 已有文案，上传宣传图非必填。图标用 `branding/` 现有方案，在公众平台上传；具体像素要求以后台为准（本次未逐项核死）。

---

## 9. 测试计划

网页版 `fps_v91.json` 只证明桌面软件渲染曾经到约 60 帧，**不能**当作小游戏性能数据。

### 9.1 开发者工具

- 用 Andy 正在下载的微信开发者工具打开 `wx_game/`，填 AppID（见第 10 节）
- 模拟器先跑通：菜单、关卡、示范、一跳、结果、每日挑战、设置、颁奖、重置进度
- 看控制台报错、存储读写、音频是否出声
- 模拟器帧率和真机往往不一致，只作功能检查

### 9.2 真机预览（必须）

文档：<https://developers.weixin.qq.com/minigame/dev/devtools/debug/RealmobileDebug.html>  
点预览，微信扫码。最好 **一台安卓、一台 iPhone**。重点看：

- 刘海/底部横条下，HUD、按钮、设置齿轮是否被挡；齿轮是否与胶囊重叠
- 点击是否一次只触发一次（不要穿透菜单打到跳水）
- 音乐/音效、入水两档、切到后台再回来、来电打断后能否恢复
- 中文是否缺字
- 竖屏锁定，转手机不应横过去
- 每日挑战：日期、换题倒计时、本地最高分、低于 60 分「继续加油」、过 0 点换题（可用调试 `setNow`，正式包关闭）

### 9.3 帧率怎么测

调试包打开帧率条（不要再用 URL 参数）：沿用现有逻辑，每 0.5 秒统计平均 FPS、帧耗时、绘制耗时，画在左上角（避开胶囊）。

建议场景（各至少 20–30 秒，安卓和 iPhone 都记）：

- 主菜单静止
- 普通关跳水（建议含转体的较高关，例如第 20 关附近）
- 每日挑战一跳（第 11–30 关，粒子更多）
- 通关颁奖（烟花、旗帜）

记录平均 FPS、0.5 秒窗口最低 FPS、是否明显掉帧。目标：尽量稳在 60，最低也不要长时间掉到影响点击判定。若不够：先确认 DPR 上限 1.5 已生效，再考虑降粒子/颁奖复杂度，而不是先动物理。测试数据以当时真机记录为准，本方案不编造数字。

正式包关闭帧率条和 `__T`。

### 9.4 30 关回归

- 第 1 关能打出满分并存档，杀掉进程再进，进度还在
- 未过关不能解锁下一关；过关（≥6 分）解锁下一关
- 每一关：示范完整、引导数字正确、能开始挑战、结果分项和提示合理
- 抽测含转体的关，确认第四次点击转体
- 重置进度有确认，确认后回到第 1 关
- 第 30 关首次过关自动颁奖，之后可从菜单重看；点击可跳过
- 每日挑战不改闯关星星；同一天多次只保留最高分；界面无排行榜入口
- 设置开关刷新后仍在

---

## 10. 分阶段工作量（估计）与 Andy 要做的事

下列小时数是「我来改」的粗估，含联调，不含等待审核、也不含以后做广告或联机。

| 阶段 | 内容 | 粗估 |
|---|---|---|
| A. 脚手架 | `game.js` / `game.json` / `project.config.json`、目录、platform 空壳，能在开发者工具画出一帧 | 3–5 小时 |
| B. 玩法与渲染迁移 | 物理、关卡、场景、角色、HUD、颁奖、主循环、DPR/安全区；此时可用临时「点全屏=跳水」验证 | 6–10 小时 |
| C. Canvas UI | 第 3 节全部界面 + 命中 + 短列表滚动 | 16–24 小时 |
| D. 音频与生命周期 | WebAudio、两段 MP3、前后台和系统中断 | 4–6 小时 |
| E. 每日挑战（单机） | 选题与本地最佳；删净排行榜；改介绍卡/结果卡 | 3–5 小时 |
| F. 合规与收尾 | 忠告页、去掉原型字样、正式包关掉调试、包体检查 | 2–4 小时 |
| G. 测试 | 模拟器 + 双真机帧率 + 30 关回归 + 修问题 | 6–10 小时 |
| **合计** | | **约 40–60 小时，约 8–12 轮** |

顺序建议：A → B（先能跳）→ D（先有声）→ C 和 E（界面，E 可和每日相关界面一起做）→ F → G。未得到 Andy 确认前不动代码。

### Andy 本人操作（我做不了或不应代做的）

1. 备案：已提交的继续等结果；发布必须等备案通过
2. 情况二资质：若尚未上传，按 `filing/README.txt` 打印、签名、捺印、拍照，在 `mp.weixin.qq.com` 上传
3. 把小游戏 **AppID** 发给我或自己填进 `project.config.json`（不要把密钥提交到仓库）
4. 用已下载的微信开发者工具登录你的开发者账号，打开工程；首次可能要选测试或正式 AppID
5. 点预览，用安卓和 iPhone 的微信扫码真机测试（需要你本机操作）
6. 开发者工具上传开发版；在公众平台把其中一个设为体验版，需要的话加体验者
7. 提审前在公众平台完成：隐私保护指引（首版拟承诺未处理个人信息）、适龄提示、版本说明、苹果开发者邮箱
8. 你点「提交审核」。通过且备案完成后，由你点发布
9. 上线初期不要开流量主；UV 等条件满足后，再一起决定是否打开 `ADS_ENABLED`

在此之前我只准备方案和（确认后的）代码改造，不会替你上传或点提交。

---

## 11. 未核实 / 需真机才能下结论的点

1. **系统字体**在安卓微信 Canvas 上的中文效果（是否缺字、是否要子集 TTF）
2. **`wx.createWebAudioContext`** 在安卓、iOS 真机对 `createOscillator`、`createBiquadFilter`、噪声缓冲、`decodeAudioData` 的完整程度；不够用再定降级
3. **《健康游戏忠告》**：平台启动页是否已展示全文，自绘是否重复。建议首版先自绘
4. 适龄等级（8+ / 12+ 等）由 Andy 按官方参考自评，方案不代选
5. 公众平台图标/截图像素、提审时「引擎」下拉的准确选项：以提交时后台为准
6. 本地存档是否被审核理解为需要披露的个人信息：以当时隐私指引选项为准
7. 开发者工具版本差异、基础库在真机上的实际版本：以 Andy 安装的工具和手机微信为准
8. 本方案不包含微信真机帧率数据；不以 `fps_v91.json` 推断小游戏表现
9. IAA 发布流程里，文化互动类与其他类目在「资质审核 / 版本审核能否并行」上有差别（见 <https://developers.weixin.qq.com/minigame/introduction/guide/iaa.html>）。当前类目以账号后台为准，本次未打开 Andy 的公众平台核对

文档核对时间：2026-11-12（Asia/Shanghai）。若官方之后改了主包上限或开通条件，以当时文档为准。

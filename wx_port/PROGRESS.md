# 改造进度

## 2026-11-12（Asia/Shanghai）第一轮：脚手架 + 玩法核心

Andy 已回复「改」。按 `PLAN.md` 做完 A、B 两阶段。所有新文件只在 `wx_port/`，未改 `index.html`、`v91_index.html` 及其他已有游戏文件。不做完整菜单、广告、上传、提审。

### 完成了什么

- 小游戏工程：`game.js`、`game.json`（竖屏）、`project.config.json`（`appid` 暂为 `touristappid`）。替换位置写在 `README.md` 和该 json 的 `appid` 字段。
- 玩法核心迁到 `wx.*`：`wx.createCanvas` / 离屏 canvas、`wx.onTouchStart`、`wx.setStorageSync`（键名仍是 `diving_v4_progress`、`diving_v3_settings`，并兼容旧键 `diving_v2_progress`）、`wx.createWebAudioContext` + 包内 `audio/entry_*.mp3`。
- 物理、30 关数据、示范求解、评分、场景/角色/HUD 渲染、入水两档音效逻辑已接入。
- 本轮只有临时入口：点屏幕进第 1 关，跳完后画简易出分层。完整菜单/选关/结果卡下一轮再做。
- 浏览器验证用的最小 `wx` shim 在 `devshim/`，已写入 `packOptions.ignore`，不打进小游戏包。

### 文件结构

```
wx_port/
  game.js  game.json  project.config.json  README.md  PLAN.md  PROGRESS.md
  audio/entry_good.mp3  audio/entry_bad.mp3
  js/platform.js  state.js  physics.js  storage.js  audio.js
      input.js  render.js  main.js  debug.js  ui.js（本轮空壳）
  devshim/wx.js  require.js  test.html  run_tests.py  last_results.json
  shots/01_idle.png  02_dive.png  03_result.png  04_reloaded.png
```

### 验证结果（Chrome 无头 + wx shim，不是微信真机）

脚本：`devshim/run_tests.py`，原始记录：`devshim/last_results.json`。

- JS 错误：0；启动错误：无。
- 30 关数据与网页版 `index.html` 对照：关号、代号、台高、周数、转体、方向、姿势全部一致；按网页版 `clear4.py` 的思路用 `solve()` 验算，30 关均为 10 分且穿模深度为 0，不一致项 0。
- 自动按示范时机点完第 1 关：得分 10.0、5 星、文案「完美！」，闯关进度解锁到第 2 关，本地最佳 `{1: 10}`。
- 存档：同一浏览器档案刷新后仍是 `unlocked: 2`、`stars[1]=5`、`best[1]=10`。写入键 `diving_v4_progress`。另测旧键 `diving_v2_progress` 迁移：`unlocked 3`、星和最佳按动作换到新关号（旧第 4 关的 3 星落到新第 2 关），符合原迁移规则。
- 帧率（**仅浏览器 + shim 模拟，不代表微信真机**）：一跳过程中采样 47 次，平均 60.0，最低 60，最高 60。叠层上写了 `shim/browser, not WeChat`。
- 截图：`wx_port/shots/01_idle.png`（标题+临时入口）、`02_dive.png`（空中跳水）、`03_result.png`（10.0 / 10 分 完美！）、`04_reloaded.png`（刷新后仍在临时首页，存档已在后台）。

### 遇到的问题

- 初次把渲染从网页抽出时，误把局部变量 `S`（轮廓数组）替换成了全局缩放 `ST.S`，并漏了 `L_TORSO`、`wrap180` 的模块导出，导致第一、二次无头跑绘制报错。修好后验证通过。
- 存档第一次「刷新后丢失」是测试脚本用了 Playwright 的 `browser.new_page()`（会新建隔离档案），不是游戏写入失败。改成同一 context 后再测，读写正常。
- 盒子上没有微信运行时，WebAudio 振荡器只在 Chrome 里试过，真机是否完整仍未核实。

### 下一轮要做的

方案第 C 阶段：Canvas 自绘完整菜单、关卡选择、关前引导、结果卡、设置；去掉临时「点屏幕进第 1 关」。每日挑战本地计分（第 E 阶段，无排行榜）可一并做或紧接着做。之后才是合规页、关掉调试、真机帧率和 30 关回归。

## 2026-11-12 23:02（Asia/Taipei）第二轮：完整 Canvas 界面

Andy 已批准整体改造。按 `PLAN.md` 在 `wx_port/` 内用 Canvas 自绘完整界面，交互和文案尽量对齐网页版 v9.1。未改 `wx_port` 外任何文件，广告保持关闭（工程内未创建广告实例）。

### 完成了什么

- 去掉临时「点屏幕进第 1 关」。首页标题「完美跳水」，副标题「30 关 · 只用点击 · 比完成度」（去掉「原型 v9.1」）。
- 选关 30 关：解锁、当前关描边、星级；可重置进度（画布确认：「确定要清除全部闯关进度吗？」）。
- 每关示范结束后进入引导：代号、中文名、分步操作提示、目标与最好成绩；按钮「开始挑战 / 再看示范 / 关卡列表」。
- 结果卡：≥6 过关、≥8 良好、10 完美；未过关为红色「未过关」。可再试、下一关、看示范、回列表；首次通关 30 关 2.8 秒后自动颁奖。
- 设置：齿轮在胶囊按钮左侧；音乐/音效开关；说明改为「可随时开关。若没有声音，点一下屏幕后再试。」
- 通关颁奖：升旗、领奖台、奖牌、彩带与号角；文案「恭喜通关！冠军」「全部 30 关 · 共 n / 150 颗星」；可跳过，结束后「返回菜单 / 再看一次」。
- 单机每日挑战：第 11–30 关抽题，连续 3 天不重复，100 分制；低于 60 显示紫色 `#7b61e8`「继续加油」；本地只记今日最佳和挑战次数；介绍/结果卡没有任何排名或排行榜按钮。
- 安全区：HUD / 卡片 / 底栏提示按 `safeArea` 与胶囊避让。短屏（H<700，覆盖 360×640）缩小字号与关卡格。中文用系统字体栈，未打包 CJK TTF。
- 新增 `js/ui.js`、`js/daily.js`、`js/ceremony.js`；重写 `main.js` 流程；`devshim` 补了触摸移动/抬起和 `_setSize`。

### 验证结果（Chrome 无头 + wx shim，不是微信真机，也不是微信开发者工具）

脚本：`devshim/run_tests.py`，原始记录：`devshim/last_results.json`。

- JS 错误：0；启动错误：无。
- 30 关与网页版对照仍全部一致；`solve()` 30 关均为 10 分、穿模 0。
- 从首页点击「开始闯关」→ 点第 1 关 → 跳过示范进引导 →「开始挑战」，求解器完成：10.0 分、5 星、「完美！」，解锁第 2 关。
- 求解器连续结算 30 关全部 10 分并触发颁奖（`firstChamp` 后进入 ceremony，seek 到约 6.0 秒可见「恭喜通关！冠军」、150/150 星、国旗升起）。
- 每日挑战（2026-11-12，第 23 关 207C）：高分 100.0 /「完美！」；低于 60 为 25.0、紫色「继续加油」。今日最佳 100、挑战次数 2。无排行榜按钮。
- 同一浏览器档案刷新后：闯关 `unlocked: 30`、`champ: true`、`stars[30]=5`；每日最佳 100、次数 2 仍在。
- 帧率（**仅浏览器 + shim 模拟，不代表微信真机**）：首页 / 选关 / 结果卡 / 每日 / 颁奖 采样均为平均 60、最低 60、最高 60（颁奖一处 overlay 60.1）。draw 约 0.07–0.30 ms。
- 截图（两种尺寸的首页、选关、结果卡、每日、颁奖；另附每日高/低分结果卡）：
  - `wx_port/shots/390x844_menu.png` `390x844_levels.png` `390x844_result.png` `390x844_daily.png` `390x844_ceremony.png`
  - `wx_port/shots/390x844_daily_high.png` `390x844_daily_low.png`
  - `wx_port/shots/360x640_menu.png` `360x640_levels.png` `360x640_result.png` `360x640_daily.png` `360x640_ceremony.png`

### 包体

- 拟上传主包（`game.js` / `game.json` / `project.config.json` / `js/*` / `audio/*`，不含 devshim、shots、Markdown）：136467 字节（133.3 KB），远低于主包 4MB 限制。
- 不含 devshim、shots 的完整工程（含 PLAN/PROGRESS/README）：171518 字节（167.5 KB）。
- 已打包 `/workspace/diving-game/wx_port_build.zip`（同样排除 devshim/shots）。

### 遇到的问题 / 限制

- 360×640 选关底部「重置进度」需上滑才完全露出；每日介绍长句会在「不限次数」处断行。
- 系统中文字体、WebAudio 合成音、刘海/胶囊避让只在浏览器 shim 里用模拟 `safeArea` 测过，尚未在微信真机核对。
- `appid` 仍为 `touristappid`。
- 验证不是微信开发者工具或真机预览。

### 还剩什么才能真机扫码预览

见本轮汇报：把 `wx_port_build.zip` 解压到电脑，用微信开发者工具导入小游戏目录，把 AppID 换成自己的，编译后点「预览」用手机微信扫码。本轮不做上传或提审。

## 2026-11-24（Asia/Shanghai）真机预览：计时兼容 + 音效读取

Andy 回复「确认」。按真机日志修复，只改 `wx_port/`，未改网页原版，未改关卡和玩法，未上传、未提审、未建仓。没有改 ellipse / 画布创建等未证实猜想。

### 真机日志（确定）

- `ReferenceError: performance is not defined at js/render.js:245`（旧行号），调用栈：`drawDiver` → `_renderInner` → `main.js` 的 `render()`。手机截图已有海天背景，没有菜单角色：背景先画完，随后画角色时抛错，主循环不再申请下一帧，按钮也没画上。
- `Error: not node js file system! path:audio/entry_good.mp3`（`entry_bad.mp3` 同样），`readFileSync worker? false`。文件在包内且是有效 MP3，问题是读取方式。

### 改了什么

- `js/render.js` 的 `drawDiver`：裸 `performance.now()` 改为 `platform.now()`。
- `js/ceremony.js` 颁奖绘制计时同样改为 `platform.now()`。工程内已无其它裸 `performance` 调用；`js/platform.js` 的 `now()` 在没有 `performance` 时退到 `Date.now()`。两者都是毫秒，差值可直接相减，物理步进仍用主循环传入的 `rdt`，时基单位未改。
- `js/platform.js` 新增 `readPackageFile`：优先 `fs.readFile`（异步），必要时再试带/不带前导 `/` 的路径，最后才尝试 `readFileSync`（并用 try/catch，避免真机抛 "not node js file system"）。
- `js/audio.js` 的入水 MP3 改为走 `readPackageFile`。`audio/entry_good.mp3`、`audio/entry_bad.mp3` 仍在包内（约 0.50s / 1.54s，44100Hz 单声道 MP3，64kbps），解码失败时仍回退到原有合成入水音。
- `js/main.js`：主循环绘制用 try/catch 包住，出错也会继续 `requestAnimationFrame`；首次错误会 `wx.showModal` 并在画布上画出报错原文（`ST.drawErr`）。

### 验证（浏览器 + wx shim，不是微信真机，也不是开发者工具）

- 语法：全部 `js/*.js` 与 `game.js` 经 `node --check` 通过。
- 缺 `performance` + `readFileSync` 抛出真机同类错误：游戏能启动，首页有「开始闯关 / 每日挑战 / 齿轮」，`drawErr` 为空，无 JS 错误；点击后 WebAudio 运行，`entry_good` / `entry_bad` 均解码成功。这只是 Chromium 模拟，不是真机。
- 完整回归 `devshim/run_tests.py`：0 JS 错误；30 关与网页版一致，求解器均为 10 分、穿模 0；第 1 关 10 分 5 星并解锁第 2 关；30 关全通触发颁奖；每日挑战（2026-11-24）高分 100「完美！」、低分 25 紫色「继续加油」；刷新后闯关与每日进度仍在。
- 上述帧率（首页/选关/结果卡/每日/颁奖采样约 60）只是浏览器 + shim 的数据，不代表微信真机，不能当作已修好的依据。

### 交付包

`/workspace/diving-game/wx_port_fix_20261124.zip`（排除 `devshim/`、`shots/`，含包内两段入水 MP3 与工程文件）。没有覆盖上一份 `wx_port_build.zip`。

## 2026-11-24（Asia/Shanghai）设置齿轮：对比度与胶囊避让

Andy 回复「Okay, da」，同意把设置齿轮改成深色图标、浅色实心底，稍微加大，并往下、往左挪开微信胶囊。只改 `wx_port/`，未改网页原版、关卡和玩法，未上传、未提审、未建仓。

### 改了什么

- `js/platform.js`：`menuButtonRect()` 优先用 `wx.getMenuButtonBoundingClientRect()`，无效时按窗口宽和状态栏高度估算，不再写死某一种机型的左右坐标。新增 `gearLayout()`：边长约 `max(44, 胶囊高度×1.28)`（上限 56），水平间距约 `0.5×胶囊高度`（至少 12），再往下偏移约 `0.28×胶囊高度`（至少 6）。点击热区比可见按钮略大一圈（约 8%），但不会伸进胶囊。`inset()` / `contentTopPad()` 让卡片从齿轮下方开始，避免被挡住；关卡内 HUD 仍用原来的 `topPad()`（闯关过程中不显示齿轮）。
- `js/ui.js`：首页、选关、引导、每日挑战、结果卡、颁奖结束、设置打开时都走同一套 `drawGear()`。不再用浅色 ⚙️ 表情。改为白色实心底、浅灰描边、深色 `#16324a` 矢量齿轮。热区跟 `gearLayout().hit` 走。闯关进行中（`state === 'run'`）和颁奖动画未结束时仍然不显示齿轮，与原来一致。

### 验证（浏览器 + wx shim，不是微信真机，也不是开发者工具）

- 语法检查通过。
- 在 390×844、360×640、430×932（模拟刘海胶囊 top=48）和 393×851（模拟较扁的胶囊 top=12）下，检查首页、设置打开、选关、第 6 关结果卡、每日挑战：齿轮都在胶囊左侧并下移，不与胶囊重叠，可见尺寸至少 44，热区不小于按钮且不伸进胶囊。截图在 `wx_port/shots/gear_preview/`（不打进包）。
- 不能据此声称真机已修好。截图里的帧率是浏览器模拟，不代表微信真机。

### 交付包

`/workspace/diving-game/wx_port_gear_20261124.zip`（排除 `devshim/`、`shots/`）。没有覆盖 `wx_port_fix_20261124.zip` 或 `wx_port_build.zip`。

## 2026-11-24（Asia/Shanghai）齿轮：跳水中显示，并改到胶囊正下方偏左

Andy 回复「OK」，批准在上一轮样式（白实心底、深色图标、加大热区）上继续改：跳水过程中也显示设置齿轮；位置改到温度计上方、胶囊正下方偏左（关卡信息条右侧）。只改 `wx_port/`，未改网页原版、关卡和玩法，未上传、未提审、未建仓。没有覆盖已交付的 zip。

### 改了什么

- `js/platform.js` 的 `gearLayout()`：齿轮改到胶囊底部下方（间距约 `0.25×胶囊高度`，至少 6），水平方向贴着胶囊左缘再略向左（约 `0.2×胶囊高度`）。不再放在关卡标题条左侧。布局只按 `getMenuButtonBoundingClientRect` 和窗口信息换算，并避开右侧周数条顶部（约 `topPad()+86`）。热区仍比可见按钮略大，但不会伸进胶囊。
- `js/render.js`：关卡信息条右边缘停在齿轮左侧，避免挡住「第 n 关…」；「示范中」标签也避开齿轮。`renderAll` 在跳水过程中也会调用 `ui.draw()`，才能画出齿轮和设置层。
- `js/ui.js`：跳水进行中显示齿轮；颁奖动画未结束仍不显示，结束后再显示。点中齿轮（按下或抬起）只打开设置，不会触发起跳/抱膝/打开；设置打开时，点控件生效，点空白关闭设置，同样不触发跳水；点画面其他区域仍控制跳水。设置说明里写了这句。
- `README.md` 已同步说明。

### 验证（浏览器 + wx shim，不是微信真机，也不是开发者工具）

- 语法检查通过。
- 在 390×844、360×640、430×932（刘海胶囊）和 393×851（较扁胶囊）下检查首页、设置、选关、第 7 关结果卡、每日挑战、跳水准备和起跳后：齿轮均在胶囊下方偏左，不与胶囊、关卡条、温度计重叠；跳水中点齿轮会打开设置且不会起跳，点画面中部仍可起跳。截图在 `wx_port/shots/gear_preview/`（不打进包）。
- 不能据此声称真机已修好。截图里的帧率是浏览器模拟，不代表微信真机。

### 交付包

`/workspace/diving-game/wx_port_gear_run_20261124.zip`（排除 `devshim/`、`shots/`）。没有覆盖 `wx_port_gear_20261124.zip`、`wx_port_fix_20261124.zip` 或 `wx_port_build.zip`。

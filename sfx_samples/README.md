# 入水音效候选（试听用，未接入游戏）

每个文件结构：先“压水花”小入水（轻、短）→ 约 0.8 秒静音 → 大水花入水。
全部为单声道 44.1kHz MP3 128kbps；`wav/` 为母带前的 WAV 源。已低通（≤ 9kHz，主体 ≤ 5kHz）、无削波（真峰值约 -3.3 dBTP），响度约 -16 LUFS（5 号约 -21 LUFS，因素材很短很尖，为避免过度压缩没有强推）。

| 文件 | 类型 | 说明 |
|---|---|---|
| 1_合成_轻柔.mp3 | 程序合成 | 柔和的“噗”声+小气泡，大水花为粉红噪声冲击+落水滴+气泡群，整体偏柔 |
| 2_合成_深沉水下感.mp3 | 程序合成 | 更闷、更低沉，气泡更多，像在泳池边稍远处听 |
| 3_合成_自然明亮.mp3 | 程序合成 | 带一点水花“沙沙”亮度，但已滤掉刺耳高频，最接近真实水花 |
| 4_真实录音_玻璃杯水声+大水花.mp3 | 真实素材剪辑 | 小入水=玻璃杯水中“咕”声，大水花=饱满的“轰”水花 |
| 5_真实录音_水花音效包.mp3 | 真实素材剪辑 | 来自 CC0 水花音效包的两段短水花，更“干脆”的水花质感 |

## 素材来源与授权（全部 CC0 / 公有领域，可商用、无需署名）
- 4 号小入水：`waterReentry.wav` —— “Skippy Fish Water Sound Collection” by jcpmcdonald，OpenGameArt，**CC0**  
  https://opengameart.org/content/skippy-fish-water-sound-collection （作者自录：一杯水+吸管+冰棒棍）
- 4 号大水花：`cannon_miss.ogg` —— “Ocean splash” by Thimras，OpenGameArt，**CC0**  
  https://opengameart.org/content/ocean-splash
- 5 号：`splash_10.ogg`（小）+ `splash_02.ogg`（大）—— “40 CC0 water / splash / slime SFX” by rubberduck，OpenGameArt，**CC0**  
  https://opengameart.org/content/40-cc0-water-splash-slime-sfx
- 另下载但未使用：“6 Short water splashes” by ezwa（OpenGameArt，CC0，https://opengameart.org/content/6-short-water-splashes）——注射器喷水，偏尖，未采用。

原始素材保存在 `src/`。所有素材均为公开直链下载，无需登录。
加工：重采样单声道、4 阶低通（4.5–5.5kHz）、40Hz 高通、淡入淡出、轻度限幅、响度标准化。

## 重新生成
`make.py`（需 numpy，合成+剪辑→wav/）然后 `master.py`（ffmpeg 限幅+响度→mp3）。

## game/（游戏里实际使用的裁剪片段）
- entry_good.mp3 — 来自样本5的「小」部分（splash_10.ogg，CC0），0.46 s。
- entry_bad.mp3 — 来自样本4的「大」部分（cannon_miss.ogg，CC0），1.5 s。

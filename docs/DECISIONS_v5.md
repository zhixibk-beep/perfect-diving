# v5 performance (2026-11-01 Asia/Shanghai)

## Problem
Andy: v4 on phone “好卡”. Style 2 `CH2.paintSoft` did per-frame soft blur / offscreen / destination-out (~18–34 ms draw).

## Fix
- Backup: `v4_index.html`
- Cache posed Style-2 bitmaps (`bakeSprite` keyed by pose + angle bucket + facing); draw with translate/rotate/uniform scale only
- `softLite`: soft look via 4 destination-out bands + gradients, **no** canvas `filter: blur`
- Pre-bake at `BAKE_S=72`; cache max 96
- Crowd step 20 during `run` (vs 14 menu)
- `?fps=1` (or `#fps`) overlay; `__T.fps()`
- Platform clearance unchanged (clear4 ALL ZERO)

## FPS (headless Chromium 390×844, software GL)
| | before dsf2 | after dsf2 | before dsf3 | after dsf3 |
|--|--|--|--|--|
| menu | ~46 | **60** | ~29 | **60** |
| demo | ~38 | **60** | ~21 | **60** |
| dive draw ms | ~18–20 | **~0.06–1** | ~29–34 | **~0.7** |

Headed play L1 (DISPLAY=:2): HUD avg **60 FPS**, draw ~0.02 ms; full dive → result. Artifacts: `v5_gameplay.mp4`, `shots/v5_*.png`.

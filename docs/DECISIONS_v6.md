# v6 performance (2026-11-01 Asia/Shanghai)

## Flip Diving research (what we can copy in Canvas 2D)

- **Engine:** MotionVolt Flip Diving is a **Unity 3D** title (native mobile + WebGL). Divers are **3D meshes** with a custom physics / **ragdoll** animation path — not soft-blur Canvas paths and not a giant per-frame CPU paint.
- **Why phones feel smooth:** GPU draws one skinned/low-poly character with simple materials; lighting and pose live on the GPU. Scenes use batching / atlases / simple shaders; fill-rate is managed. There is no “rebuild soft shadows every joint angle change” on the CPU.
- **What a single-file HTML5 Canvas 2D prototype can copy:** treat the diver like a **pose sprite atlas** — bake a small set of discrete poses once, then each frame only `translate` / `rotate` / `scale` + `drawImage`. Cap canvas DPR. Do not redraw expensive crowd dots or dense water polylines during a dive.
- **What we cannot honestly copy:** true 3D meshes, GPU skinning, or Unity batching inside one Canvas2D file.

## Why v5 still felt 卡 on phone

- Steady-state `drawImage` after a cache hit was already cheap (~0.02 ms).
- **Bake thrashing** was the real hitch: cache keys included **interpolated joint angles (4°) + rot (15°)**. One tuck transition created **~60 unique keys**; each miss cost **~3.5 ms** on desktop software GL (worse on mid phones / WeChat). Demo saw **~42 bakes / 150 frames**.
- Extra fill: DPR up to **3** → canvas **1170×2532**; crowd drew hundreds of `arc` fills every frame; water drew 7 dense sine polylines every frame.

## v6 fix (Style-2 kept, Flip-Diving-style atlas — no flat revert)

Backup: `v5_index.html`. Current: `index.html` (title 原型 v6).

1. **Discrete pose atlas:** key = `targetPose|facing` only (stand/crouch/takeoff/air/tuck/pike/straight × ±1). Visual pose snaps to target name; physics/collision still use interpolated `dv.p`. Fixed body-local lighting (no rot buckets).
2. **Prewarm** 14 sprites at load / dive start → **0 bake misses** during demo/dive after warm.
3. **DPR cap 1.5** (was 3) → canvas **585×1266** at mobile CSS 390×844.
4. **During `run`:** skip crowd person dots; fewer water wave strokes.
5. **softLite:** 2 shade bands (was 4); `BAKE_S=56`.
6. Restore **twist squash** via `scale(|twS|)`.
7. Kept v5 gameplay features (SFX 4/5 wiring hooks, level order, progress, FINA codes, `?fps=1`).

Flat v3 character **not** reverted — atlas path hit the smoothness goal while keeping Style-2 look.

## FPS (headless Chromium 390×844, software GL)

| | v5 dsf2 | **v6 dsf2** | v5 dsf3 | **v6 dsf3** |
|--|--|--|--|--|
| menu FPS | 60 | **60** | 60 | **60** |
| demo FPS | 60 | **60** | 60 | **60** |
| dive FPS | 60 | **60** | 60 | **60** |
| diver draw ms (demo) | ~0.88 | **~0.02** | ~0.77 | **~0.02** |
| cache / bake thrash | ~67 growing | **14 stable, 0 misses** | ~67 | **14 stable** |
| effective DPR / canvas | 2 / 780×1688 | **1.5 / 585×1266** | 3 / 1170×2532 | **1.5 / 585×1266** |

Note: headless averages already looked “60” in v5; the phone 卡 was **miss hitching** + **huge canvas**, which v6 removes.

Platform clearance: `clear4.py` → **ALL ZERO**.

Headed play (DISPLAY=:2): L1 full + harder twist level; HUD ~60 FPS; artifacts `v6_gameplay.mp4`, `shots/v6_*.png`.

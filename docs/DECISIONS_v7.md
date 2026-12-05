# v7 decisions (2026-11-01)

Owner feedback: "换回最初那个不卡的角色吧，但是把她的头部画得好看一点…背景参考 Flip Diving 的背景，海上天空之类的，简洁一点。"

## Character
- Style‑2 / CH2 (sprite atlas, soft body) removed entirely. Back to the original flat v1–v3 character: tapered limb capsules, quadratic‑curve red swimsuit torso, white stripe, far limbs drawn in a darker shade. Same pose skeleton (`fk`) and draw order.
- New head (female). Drawn in head‑local axes (x = face direction, y = up from `angles.hd`) through one `ctx.transform`, so it rotates and mirrors correctly with the body. It is about 14 simple fills and strokes, with no blur, shadows or offscreen work:
  - side‑profile skull with forehead, brow, nose, lips, chin and jaw;
  - neck;
  - sleek dark hair with a hairline, a high bun with a yellow hair tie and a highlight stroke;
  - ear, eyebrow, almond eye with a lash line, nostril, lips and a light blush.
- Clearance: `outlineWorld` now builds points from the same capsule widths that are drawn (arms, legs, feet), the torso outline and a head and bun polygon. `platViol` and `placeOnPlatform` are unchanged. clear4.py: ALL ZERO (30 levels × 145 cases).

## Background (Flip Diving‑like)
- The stadium and crowd are removed. The scene is now a clean sky gradient, a sun with a glow, five soft clouds, two faint distant islands, the horizon and a calm sea with perspective colour bands and sun glints.
- Two layers (sky and sea) are baked to offscreen canvases once. They are re‑baked only when W, H or DPR change, and each frame does 2 `drawImage` calls. The horizon sits at `min(0.56H, waterline)`, so the camera follow still works.
- The tower and platform, underwater gradient (2 cheap wave lines), splash and water overlay are kept.

## Performance
- DPR cap is still 1.5. The per‑frame `CH2.prewarmAtlas` setTimeout bug in `loop()` is gone. `__T.fps().cache` is now always 0.
- Everything else is unchanged: SFX 4/5, twist levels last (L26–L30), progress save, FINA codes, demo and guide, stars, height meter, settings, `?fps=1` HUD.

#!/usr/bin/env python3
"""检查设置齿轮：胶囊正下方偏左、跳水中可见、热区不误触跳水。
浏览器 + wx shim，不是微信真机。"""
import json, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/workspace/diving-game/wx_port")
CHROME = "/usr/bin/google-chrome"
OUT_DIR = ROOT / "shots" / "gear_preview"
OUT_DIR.mkdir(parents=True, exist_ok=True)
RESULT = ROOT / "devshim" / "gear_results.json"

CASES = [
    {"name": "390x844", "w": 390, "h": 844, "cap": None},
    {"name": "360x640", "w": 360, "h": 640, "cap": None},
    {"name": "430x932_notch", "w": 430, "h": 932, "cap": {"width": 87, "height": 32, "top": 48, "right": 422, "bottom": 80, "left": 335}},
    {"name": "393x851_android", "w": 393, "h": 851, "cap": {"width": 90, "height": 36, "top": 12, "right": 385, "bottom": 48, "left": 295}},
]

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]; s.close(); return p

def ev(page, js, arg=None):
    return page.evaluate(js) if arg is None else page.evaluate(js, arg)

def overlaps(a, b, pad=0):
    return not (a["x"] + a["w"] + pad <= b["x"] or b["x"] + b["w"] + pad <= a["x"] or a["y"] + a["h"] + pad <= b["y"] or b["y"] + b["h"] + pad <= a["y"])

def check_layout(page, label, expect_gear=True, bar=None, thermo=None):
    st = ev(page, "()=>__T.state()")
    hits = ev(page, "()=>__T.hits()")
    gear_hit = next((h for h in (hits or []) if h.get("id") == "gear"), None)
    g = st.get("gear") or {}
    cap = st.get("cap") or {}
    issues = []
    if not expect_gear:
        if gear_hit:
            issues.append("gear should be hidden in " + label)
        return {"state": st.get("state"), "ok": not issues, "issues": issues, "label": label}

    if not gear_hit:
        issues.append("gear hit missing in state " + str(st.get("state")) + " / " + label)
        return {"state": st.get("state"), "ok": False, "issues": issues, "gear": g, "cap": cap, "label": label}

    vis = {"x": g.get("x"), "y": g.get("y"), "w": g.get("w"), "h": g.get("h")}
    capr = {"x": cap.get("left"), "y": cap.get("top"), "w": cap.get("width"), "h": cap.get("height")}
    if vis["w"] < 44 or vis["h"] < 44:
        issues.append("visual size too small: " + str(vis))
    # 在胶囊下方
    if vis["y"] < cap.get("bottom", 0) + 3:
        issues.append("gear not below capsule: vis.y=%s cap.bottom=%s" % (vis["y"], cap.get("bottom")))
    # 偏左但仍在胶囊水平范围内或略伸到胶囊左侧
    cap_mid = cap.get("left", 0) + (cap.get("width") or 0) / 2
    if vis["x"] > cap_mid:
        issues.append("gear not slightly left under capsule: vis.x=%s cap_mid=%s" % (vis["x"], cap_mid))
    if vis["x"] + vis["w"] < cap.get("left", 0) - 12:
        issues.append("gear too far left of capsule")
    if overlaps(vis, capr):
        issues.append("visual overlaps capsule")
    # 不挡住关卡条
    if bar:
        if overlaps(vis, bar):
            issues.append("gear overlaps level bar " + str(bar))
        if vis["x"] < bar["x"] + bar["w"] - 2:
            # allow only if no overlap; if x is left of bar right, that's overlap already flagged
            pass
    if thermo and overlaps(vis, thermo):
        issues.append("gear overlaps thermometer " + str(thermo))
    ht = {"x": gear_hit["x"], "y": gear_hit["y"], "w": gear_hit["w"], "h": gear_hit["h"]}
    if abs(ht["w"] - vis["w"]) > 16 or abs(ht["h"] - vis["h"]) > 16:
        issues.append("hit size diverges from visual: hit=%s vis=%s" % (ht, vis))
    if ht["w"] < vis["w"] or ht["h"] < vis["h"]:
        issues.append("hit smaller than visual")
    if overlaps(ht, capr):
        issues.append("hit overlaps capsule")
    return {
        "state": st.get("state"),
        "settingsOpen": st.get("settingsOpen"),
        "phase": st.get("phase"),
        "vis": vis,
        "hit": ht,
        "cap": cap,
        "bar": bar,
        "ok": not issues,
        "issues": issues,
        "label": label,
    }

def shot(page, name):
    path = OUT_DIR / name
    page.screenshot(path=str(path))
    return str(path)

def hud_metrics(page):
    return ev(page, """()=>{
      const cap = __T.state().cap || {};
      const gear = __T.state().gear || {};
      const padY = Math.max((cap.bottom||0), 0) + 8;
      const right = Math.min(__T.state().W-10, (cap.left||__T.state().W)-8, (gear.x||__T.state().W)-8);
      const barW = Math.max(120, right-10);
      const thermo = { x: __T.state().W-44-8, y: padY+94-8, w: 22+16, h: Math.min(__T.state().H*0.34,280)+44 };
      return { bar: { x:10, y:padY, w:barW, h:50 }, thermo: thermo, padY };
    }""")

def run_case(page, case):
    w, h = case["w"], case["h"]
    page.set_viewport_size({"width": w, "height": h})
    ev(page, """([w,h,cap])=>{
      window.__WX_WIDTH=w; window.__WX_HEIGHT=h;
      window.__WX_MENU_BUTTON = cap || null;
      if (wx._setSize) wx._setSize(w,h);
    }""", [w, h, case["cap"]])
    page.wait_for_timeout(250)
    rec = {"name": case["name"], "w": w, "h": h, "cap": case["cap"], "pages": {}, "ok": True}

    ev(page, "()=>__T.toMenu()")
    page.wait_for_timeout(200)
    rec["pages"]["menu"] = check_layout(page, "menu")
    rec["pages"]["menu"]["shot"] = shot(page, case["name"] + "_menu.png")

    ev(page, "()=>__T.tap('gear')")
    page.wait_for_timeout(200)
    rec["pages"]["settings"] = check_layout(page, "settings")
    rec["pages"]["settings"]["shot"] = shot(page, case["name"] + "_settings.png")
    ev(page, "()=>__T.tap('set-close')")
    page.wait_for_timeout(150)

    ev(page, "()=>__T.openLevels()")
    page.wait_for_timeout(200)
    rec["pages"]["levels"] = check_layout(page, "levels")
    rec["pages"]["levels"]["shot"] = shot(page, case["name"] + "_levels.png")

    # 第 7 关结果卡（用户提到的关卡条文案）
    ev(page, "()=>__T.applySimulated(6)")
    page.wait_for_timeout(250)
    m = hud_metrics(page)
    rec["pages"]["result_l7"] = check_layout(page, "result_l7", bar=m.get("bar"), thermo=m.get("thermo"))
    rec["pages"]["result_l7"]["shot"] = shot(page, case["name"] + "_result_l7.png")
    rec["pages"]["result_l7"]["hud"] = m

    # 跳水起跳画面：第 1 关准备起跳，应能看到齿轮
    ev(page, "()=>__T.startPlay(0)")
    page.wait_for_timeout(300)
    m2 = hud_metrics(page)
    rec["pages"]["run_ready"] = check_layout(page, "run_ready", bar=m2.get("bar"))
    rec["pages"]["run_ready"]["shot"] = shot(page, case["name"] + "_run_ready.png")

    # 点齿轮应打开设置，且不会起跳
    st_before = ev(page, "()=>__T.state()")
    ev(page, "()=>__T.tap('gear')")
    page.wait_for_timeout(200)
    st_after = ev(page, "()=>__T.state()")
    dive_issues = []
    if not st_after.get("settingsOpen"):
        dive_issues.append("tap gear during run did not open settings")
    if st_after.get("phase") != st_before.get("phase"):
        dive_issues.append("tapping gear changed dive phase from %s to %s" % (st_before.get("phase"), st_after.get("phase")))
    rec["pages"]["run_settings"] = check_layout(page, "run_settings")
    rec["pages"]["run_settings"]["shot"] = shot(page, case["name"] + "_run_settings.png")
    rec["pages"]["run_settings"]["phaseBefore"] = st_before.get("phase")
    rec["pages"]["run_settings"]["phaseAfter"] = st_after.get("phase")
    rec["pages"]["run_settings"]["issues"] += dive_issues
    rec["pages"]["run_settings"]["ok"] = rec["pages"]["run_settings"]["ok"] and not dive_issues

    ev(page, "()=>__T.tap('set-close')")
    page.wait_for_timeout(150)

    # 点画面中部应起跳（phase 离开 ready）
    ev(page, "()=>{ const g=__T.state().gear; return {gx:g&&g.x, gy:g&&g.y}; }")
    box = page.locator("canvas").first
    # click well left/center, away from gear
    box.click(position={"x": int(w * 0.35), "y": int(h * 0.55)})
    page.wait_for_timeout(400)
    st_jump = ev(page, "()=>__T.state()")
    rec["pages"]["run_jump"] = check_layout(page, "run_jump", bar=hud_metrics(page).get("bar"))
    rec["pages"]["run_jump"]["shot"] = shot(page, case["name"] + "_run_jump.png")
    rec["pages"]["run_jump"]["phase"] = st_jump.get("phase")
    if st_jump.get("phase") in (None, "ready"):
        rec["pages"]["run_jump"]["issues"].append("center tap did not start dive, phase=" + str(st_jump.get("phase")))
        rec["pages"]["run_jump"]["ok"] = False

    ev(page, "()=>__T.toMenu()")
    ev(page, "()=>__T.openDaily()")
    ev(page, "()=>__T.skipDemo()")
    page.wait_for_timeout(250)
    st = ev(page, "()=>__T.state()")
    if st.get("state") == "run":
        ev(page, "()=>__T.skipDemo()")
        page.wait_for_timeout(200)
    rec["pages"]["daily"] = check_layout(page, "daily")
    rec["pages"]["daily"]["shot"] = shot(page, case["name"] + "_daily.png")

    ev(page, "()=>__T.toMenu()")
    rec["ok"] = all(p.get("ok") for p in rec["pages"].values())
    return rec

def main():
    out = {"ok": False, "env": "devshim + headless Chrome，不是微信真机 / 不是微信开发者工具", "cases": [], "errors": []}
    port = free_port()
    srv = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(0.4)
    url = f"http://127.0.0.1:{port}/devshim/test.html?w=390&h=844"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME,
                args=["--no-sandbox", "--disable-gpu", "--autoplay-policy=no-user-gesture-required", "--use-gl=swiftshader"],
            )
            context = browser.new_context(viewport={"width": 390, "height": 844})
            page = context.new_page()
            page.on("pageerror", lambda e: out["errors"].append(str(e)))
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(400)
            boot = ev(page, "()=>window.__bootErr")
            if boot:
                raise RuntimeError(boot)
            for case in CASES:
                rec = run_case(page, case)
                out["cases"].append(rec)
            browser.close()
    except Exception as e:
        out["errors"].append(repr(e))
    finally:
        srv.kill()
    out["ok"] = (not out["errors"]) and all(c.get("ok") for c in out["cases"])
    RESULT.write_text(json.dumps(out, ensure_ascii=False, indent=2))
    # compact print
    print("ok=", out["ok"], "errors=", out["errors"])
    for c in out["cases"]:
        print("==", c["name"], "ok=", c["ok"])
        for k, v in c["pages"].items():
            vis = v.get("vis")
            extra = ""
            if vis:
                extra = " vis=(%s,%s) %sx%s" % (vis.get("x"), vis.get("y"), vis.get("w"), vis.get("h"))
            print("  ", k, "state=", v.get("state"), "ok=", v.get("ok"), extra, "issues=", v.get("issues"))
    return 0 if out["ok"] else 1

if __name__ == "__main__":
    sys.exit(main())

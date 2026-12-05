#!/usr/bin/env python3
"""模拟「无 performance」以及 readFileSync 抛出真机同类错误。
浏览器 + shim，不是微信真机。"""
import json, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/workspace/diving-game/wx_port")
CHROME = "/usr/bin/google-chrome"
OUT = ROOT / "devshim" / "noperf_results.json"

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]; s.close(); return p

def ev(page, js, arg=None):
    return page.evaluate(js) if arg is None else page.evaluate(js, arg)

def main():
    out = {
        "ok": False,
        "env": "devshim + headless Chrome; performance removed; readFileSync throws; not WeChat device",
        "errors": [],
        "jsErrors": [],
        "bootErr": None,
    }
    port = free_port()
    srv = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(0.4)
    url = f"http://127.0.0.1:{port}/devshim/test_noperf.html"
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
            page.wait_for_timeout(500)
            out["bootErr"] = ev(page, "()=>window.__bootErr")
            out["jsErrors"] = ev(page, "()=>window.__jsErrors.slice()")
            out["envProbe"] = ev(page, "()=>window.__envProbe")
            out["hasT"] = ev(page, "()=>typeof __T")
            if out["bootErr"] or out["hasT"] != "object":
                raise RuntimeError("boot failed")
            st = ev(page, "()=>__T.state()")
            out["state"] = st
            hits = ev(page, "()=>__T.hits()")
            out["hitIds"] = [h.get("id") for h in (hits or [])]
            t0 = ev(page, "()=>Date.now()")
            page.wait_for_timeout(400)
            t1 = ev(page, "()=>Date.now()")
            fps = ev(page, "()=>__T.fps()")
            out["clock"] = {"waitedMs": t1 - t0, "fpsNote": (fps or {}).get("note"), "overlay_ms": (fps or {}).get("ms")}
            box = page.locator("canvas").first
            box.click(position={"x": 200, "y": 400})
            page.wait_for_timeout(1500)
            out["audio"] = ev(page, "()=>__T.audio()")
            out["clips"] = ev(page, "()=>__T.clips()")
            out["stateAfterClick"] = ev(page, "()=>__T.state()")
            out["jsErrorsAfter"] = ev(page, "()=>window.__jsErrors.slice()")
            clips = set((out["clips"] or {}).get("decoded") or [])
            out["ok"] = bool(
                not out["bootErr"]
                and not out["errors"]
                and not out["jsErrors"]
                and not out["jsErrorsAfter"]
                and st.get("state") == "menu"
                and not st.get("drawErr")
                and not (out["stateAfterClick"] or {}).get("drawErr")
                and "btnStart" in (out["hitIds"] or [])
                and clips >= {"good", "bad"}
                and not (out["clips"] or {}).get("err")
                and (out["envProbe"] or {}).get("perfType") == "undefined"
                and (out["audio"] or {}).get("ctx") is True
            )
            shot = ROOT / "devshim" / "noperf_menu.png"
            page.screenshot(path=str(shot))
            out["shot"] = str(shot)
            browser.close()
    except Exception as e:
        out["errors"].append(repr(e))
        out["ok"] = False
    finally:
        srv.kill()
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2))
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0 if out.get("ok") else 1

if __name__ == "__main__":
    sys.exit(main())

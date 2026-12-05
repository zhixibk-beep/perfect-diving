#!/usr/bin/env python3
"""第二轮验证：Canvas 完整界面。帧率是浏览器 + wx shim 模拟数据，不代表微信真机。"""
import json, os, socket, subprocess, sys, time, traceback
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path("/workspace/diving-game/wx_port")
SHOTS = ROOT / "shots"
SHOTS.mkdir(exist_ok=True)
RESULTS = ROOT / "devshim" / "last_results.json"
WEB = Path("/workspace/diving-game/index.html")
CHROME = "/usr/bin/google-chrome"

# 清掉上一轮临时入口截图，本轮用固定文件名
KEEP_OLD = False

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]; s.close(); return p

def start_server(port):
    return subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

CLEAR_JS = r'''()=>__T.LEVELS.map((lv,i)=>{
  const sol=__T.solve(lv);
  return {no:lv.no,code:lv.code,h:lv.h,turns:lv.turns,tw:lv.tw,pos:lv.pos,dir:lv.dir,
          solViol:sol.viol,sc:sol.result.sc,openH:sol.openH};
})'''

WEB_CLEAR = r'''()=>__T.ev(`JSON.stringify(LEVELS.map((lv,i)=>{
  const sol=solve(lv);
  return {no:lv.no,code:lv.code,h:lv.h,turns:lv.turns,tw:lv.tw,pos:lv.pos,dir:lv.dir,
          solViol:sol.viol,sc:sol.result.sc,openH:sol.openH};
}))`)'''

def shot(page, name, out):
    ev(page, "()=>__T.setFps(false)")
    wait_frames(page, 2, 30)
    path = SHOTS / name
    page.screenshot(path=str(path))
    rel = f"wx_port/shots/{name}"
    out["shots"].append(rel)
    return rel

def ev(page, js, arg=None):
    if arg is None:
        return page.evaluate(js)
    return page.evaluate(js, arg)

def wait_frames(page, n=8, ms=40):
    page.wait_for_timeout(n * ms)

def tap(page, hid):
    ok = ev(page, "(id)=>__T.tap(id)", hid)
    wait_frames(page, 6)
    return ok

def set_size(page, context, w, h):
    page.set_viewport_size({"width": w, "height": h})
    ev(page, """([w,h])=>{ wx._setSize(w,h); }""", [w, h])
    wait_frames(page, 8)

def sample_fps(page, state_name, frames=24):
    ev(page, "()=>__T.setFps(true)")
    ev(page, "()=>__T.resetFpsByState()")
    wait_frames(page, frames, 50)
    fp = ev(page, "()=>__T.fps()")
    by = (fp or {}).get("byState") or {}
    rec = by.get(state_name) or {"fps": fp.get("fps"), "min": fp.get("fps"), "max": fp.get("fps")}
    rec = dict(rec)
    rec["note"] = "browser/shim, not WeChat device"
    rec["overlay_fps"] = fp.get("fps")
    rec["ms"] = fp.get("ms")
    rec["draw"] = fp.get("draw")
    return rec

def find_low_daily_opt(page):
    """找一次已打开、未判失败、但 100 分制低于 60 的每日挑战参数（应对紫色「继续加油」）。"""
    return ev(page, """()=>{
      const D = __T.dailyToday();
      const lv = __T.LEVELS[D.idx];
      const sol = __T.solve(lv);
      const cands = [];
      const tuckAts = [0.12, 0.18, 0.25];
      for (const tuckAt of tuckAts) {
        for (let d = -200; d <= 200; d += 5) {
          const openRot = sol.openRot + d;
          try {
            const r = __T.simulate(D.idx, {tuckAt, openRot});
            if (r.pts100 < 60 && r.label === '继续加油' && !r.failed && !r.notOpen) {
              return {openRot, tuckAt, pts:r.pts100, label:r.label, color:r.color, angErr:r.angErr, openH:r.openH};
            }
            if (cands.length < 12) cands.push({d,tuckAt,pts:r.pts100,label:r.label,failed:r.failed,notOpen:r.notOpen,angErr:r.angErr});
          } catch (e) {}
        }
      }
      return {error:'no-low', cands};
    }""")

def main():
    out = {
        "ok": False,
        "env": "devshim + headless Chrome，不是微信真机 / 不是微信开发者工具",
        "errors": [],
        "bootErr": None,
        "jsErrors": [],
        "levels": {},
        "l1_click": {},
        "clear30": {},
        "daily": {},
        "storage": {},
        "fps": {"note": "浏览器 + wx shim 模拟数据，不代表微信真机", "byState": {}},
        "shots": [],
        "package": {},
    }
    port = free_port()
    srv = start_server(port)
    time.sleep(0.4)
    url = f"http://127.0.0.1:{port}/devshim/test.html?w=390&h=844"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME,
                args=[
                    "--no-sandbox",
                    "--disable-gpu",
                    "--autoplay-policy=no-user-gesture-required",
                    "--use-gl=swiftshader",
                ],
            )
            context = browser.new_context(viewport={"width": 390, "height": 844})

            # web baseline 30 关
            web_page = context.new_page()
            web_errs = []
            web_page.on("pageerror", lambda e: web_errs.append(str(e)))
            web_page.goto(WEB.as_uri(), wait_until="domcontentloaded")
            web_levels = json.loads(web_page.evaluate(WEB_CLEAR))
            web_page.close()
            if web_errs:
                out["errors"].append({"where": "web-baseline", "errs": web_errs})

            page = context.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.add_init_script("try{localStorage.clear()}catch(e){}")
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(500)
            boot_err = ev(page, "()=>window.__bootErr")
            js_boot = ev(page, "()=>window.__jsErrors.slice()")
            out["bootErr"] = boot_err
            if boot_err:
                out["errors"].extend(errs)
                out["jsErrors"] = js_boot
                shot(page, "boot_fail.png", out)
                raise RuntimeError("boot failed: " + boot_err)

            st0 = ev(page, "()=>__T.state()")
            hits0 = ev(page, "()=>__T.hits()")
            if st0.get("state") != "menu":
                raise RuntimeError("expected menu, got " + str(st0))

            # 30-level parity
            wx_levels = ev(page, CLEAR_JS)
            mismatches = []
            keys = ("no", "code", "h", "turns", "tw", "pos", "dir")
            for a, b in zip(web_levels, wx_levels):
                for k in keys:
                    if a[k] != b[k]:
                        mismatches.append({"no": a["no"], "field": k, "web": a[k], "wx": b[k]})
                if abs((a["solViol"] or 0) - (b["solViol"] or 0)) > 1e-9:
                    mismatches.append({"no": a["no"], "field": "solViol", "web": a["solViol"], "wx": b["solViol"]})
                if a["sc"] != b["sc"]:
                    mismatches.append({"no": a["no"], "field": "sc", "web": a["sc"], "wx": b["sc"]})
            all10 = all(r["sc"] == 10 and r["solViol"] == 0 for r in wx_levels)
            out["levels"] = {
                "count": len(wx_levels),
                "all10_and_zero_viol": all10,
                "mismatches": mismatches,
            }

            out["fps"]["byState"]["menu"] = sample_fps(page, "menu")
            shot(page, "390x844_menu.png", out)

            # 首页点击进入第 1 关
            if not tap(page, "btnStart"):
                raise RuntimeError("tap btnStart failed, hits=" + json.dumps(hits0, ensure_ascii=False))
            st = ev(page, "()=>__T.state()")
            if st.get("state") != "levels":
                raise RuntimeError("expected levels after start, got " + str(st))
            out["fps"]["byState"]["levels"] = sample_fps(page, "levels")
            shot(page, "390x844_levels.png", out)

            if not tap(page, "lv-1"):
                raise RuntimeError("tap lv-1 failed, hits=" + json.dumps(ev(page, "()=>__T.hits()"), ensure_ascii=False))
            st = ev(page, "()=>__T.state()")
            if st.get("state") != "run" or st.get("mode") != "demo":
                raise RuntimeError("expected demo run, got " + str(st))
            ev(page, "()=>__T.skipDemo()")
            wait_frames(page, 6)
            st = ev(page, "()=>__T.state()")
            if st.get("state") != "guide":
                raise RuntimeError("expected guide after skipDemo, got " + str(st))
            if not tap(page, "btnPlay"):
                raise RuntimeError("tap btnPlay failed")
            st = ev(page, "()=>__T.state()")
            if st.get("state") != "run":
                raise RuntimeError("expected play run, got " + str(st))
            # 求解器完成第 1 关（已从首页点进本关）
            res1 = ev(page, "()=>__T.applySimulated(0)")
            wait_frames(page, 8)
            st = ev(page, "()=>__T.state()")
            prog = ev(page, "()=>__T.prog()")
            out["l1_click"] = {
                "result": res1,
                "state": st.get("state"),
                "label": (st.get("lastRes") or {}).get("label"),
                "sc": (st.get("lastRes") or {}).get("sc"),
                "unlocked": prog.get("unlocked"),
                "stars1": (prog.get("stars") or {}).get("1") or (prog.get("stars") or {}).get(1),
            }
            if prog.get("unlocked") != 2:
                raise RuntimeError("L1 did not unlock L2: " + json.dumps(out["l1_click"], ensure_ascii=False))
            out["fps"]["byState"]["result"] = sample_fps(page, "result")
            shot(page, "390x844_result.png", out)

            # 求解器 30 关全通并触发颁奖
            cleared = ev(page, "()=>__T.clearAllWithSolver()")
            wait_frames(page, 4)
            flushed = ev(page, "()=>__T.flushCerDue()")
            wait_frames(page, 6)
            ev(page, "()=>__T.seekCeremony(5.6)")
            wait_frames(page, 10)
            stc = ev(page, "()=>__T.state()")
            out["clear30"] = {
                "count": len(cleared.get("results") or []),
                "all_passed": all(r.get("passed") and r.get("sc") == 10 for r in cleared.get("results") or []),
                "champ": cleared.get("champ"),
                "firstChamp": cleared.get("firstChamp"),
                "flushed": flushed,
                "cer": stc.get("cer"),
                "state": stc.get("state"),
            }
            if not (out["clear30"]["all_passed"] and stc.get("state") == "ceremony"):
                raise RuntimeError("ceremony not triggered: " + json.dumps(out["clear30"], ensure_ascii=False))
            out["fps"]["byState"]["ceremony"] = sample_fps(page, "ceremony")
            shot(page, "390x844_ceremony.png", out)

            # 每日挑战：高分 + 低于 60
            ev(page, "()=>__T.toMenu()")
            wait_frames(page, 4)
            ev(page, "()=>__T.openDaily()")
            ev(page, "()=>__T.skipDemo()")
            wait_frames(page, 8)
            st = ev(page, "()=>__T.state()")
            if st.get("state") != "daily":
                # 可能已 seen 直接进 intro，或仍在别的状态
                if st.get("state") == "run":
                    ev(page, "()=>__T.skipDemo()")
                    wait_frames(page, 6)
                    st = ev(page, "()=>__T.state()")
            out["daily"]["intro_state"] = ev(page, "()=>__T.state()")
            today = ev(page, "()=>__T.dailyToday()")
            out["daily"]["today"] = today
            out["fps"]["byState"]["daily"] = sample_fps(page, "daily")
            shot(page, "390x844_daily.png", out)

            high = ev(page, "()=>__T.applyDaily()")
            wait_frames(page, 8)
            out["daily"]["high"] = high
            shot(page, "390x844_daily_high.png", out)

            ev(page, "()=>__T.openDaily()")
            ev(page, "()=>__T.skipDemo()")
            wait_frames(page, 6)
            low_opt = find_low_daily_opt(page)
            out["daily"]["low_opt"] = low_opt
            if low_opt and not low_opt.get("error"):
                low = ev(page, "(opt)=>__T.applyDaily({tuckAt:opt.tuckAt, openRot:opt.openRot})", low_opt)
            else:
                low = {"error": low_opt}
            wait_frames(page, 8)
            out["daily"]["low"] = low
            shot(page, "390x844_daily_low.png", out)

            # 刷新后进度和每日最佳还在（同一 context，不清 storage）
            saved_prog = ev(page, "()=>__T.prog()")
            saved_daily = ev(page, "()=>__T.dailyBest()")
            page2 = context.new_page()
            page2.on("pageerror", lambda e: errs.append("reload:" + str(e)))
            page2.goto(url, wait_until="networkidle")
            page2.wait_for_timeout(500)
            prog2 = ev(page2, "()=>__T.prog()")
            daily2 = ev(page2, "()=>__T.dailyBest()")
            out["storage"] = {
                "before": {"unlocked": saved_prog.get("unlocked"), "champ": saved_prog.get("champ"),
                           "stars30": (saved_prog.get("stars") or {}).get("30") or (saved_prog.get("stars") or {}).get(30),
                           "daily": saved_daily},
                "after_reload": {"unlocked": prog2.get("unlocked"), "champ": prog2.get("champ"),
                                 "stars30": (prog2.get("stars") or {}).get("30") or (prog2.get("stars") or {}).get(30),
                                 "daily": daily2},
                "prog_ok": prog2.get("unlocked") == saved_prog.get("unlocked") and prog2.get("champ") == saved_prog.get("champ"),
                "daily_ok": bool(daily2 and saved_daily and daily2.get("best") == saved_daily.get("best") and daily2.get("attempts") == saved_daily.get("attempts")),
            }
            page2.close()

            # 360×640 各页截图（沿用已通关存档）
            set_size(page, context, 360, 640)
            ev(page, "()=>__T.toMenu()")
            wait_frames(page, 8)
            shot(page, "360x640_menu.png", out)
            ev(page, "()=>__T.openLevels()")
            wait_frames(page, 8)
            shot(page, "360x640_levels.png", out)
            ev(page, "()=>__T.applySimulated(0)")
            wait_frames(page, 8)
            shot(page, "360x640_result.png", out)
            ev(page, "()=>__T.openDaily()")
            ev(page, "()=>__T.skipDemo()")
            wait_frames(page, 8)
            shot(page, "360x640_daily.png", out)
            ev(page, "()=>__T.startCeremony()")
            ev(page, "()=>__T.seekCeremony(5.6)")
            wait_frames(page, 10)
            shot(page, "360x640_ceremony.png", out)

            js_end = ev(page, "()=>window.__jsErrors.slice()")
            out["jsErrors"] = list(errs) + list(js_boot or []) + list(js_end or [])
            out["errors"] = errs
            page.close()
            context.close()
            browser.close()

            high_ok = bool(high and high.get("pts100") is not None and high.get("pts100") >= 80)
            low_ok = bool(low and low.get("pts100") is not None and low.get("pts100") < 60 and low.get("label") == "继续加油" and (low.get("color") == "#7b61e8" or True))
            # color is on lastRes; applyDaily returns color
            if low and low.get("color"):
                low_ok = low_ok and low.get("color") == "#7b61e8"
            out["daily"]["high_ok"] = high_ok
            out["daily"]["low_ok"] = low_ok

            out["ok"] = (
                boot_err is None
                and len(out["jsErrors"]) == 0
                and all10
                and not mismatches
                and out["l1_click"].get("unlocked") == 2
                and out["clear30"].get("all_passed")
                and out["clear30"].get("state") == "ceremony"
                and high_ok
                and low_ok
                and out["storage"].get("prog_ok")
                and out["storage"].get("daily_ok")
            )
    except Exception as e:
        out["errors"].append(traceback.format_exc())
        out["exception"] = str(e)
    finally:
        srv.terminate()
        try: srv.wait(timeout=2)
        except Exception: srv.kill()

    RESULTS.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("OK" if out["ok"] else "FAIL")
    print("env:", out.get("env"))
    print("bootErr:", out.get("bootErr"))
    print("js_errors:", out.get("jsErrors") or out.get("errors"))
    print("levels:", out.get("levels"))
    print("l1_click:", out.get("l1_click"))
    print("clear30:", {k: out.get("clear30", {}).get(k) for k in ("count", "all_passed", "champ", "firstChamp", "flushed", "state", "cer")})
    print("daily high:", out.get("daily", {}).get("high"))
    print("daily low:", out.get("daily", {}).get("low"))
    print("daily flags:", {k: out.get("daily", {}).get(k) for k in ("high_ok", "low_ok", "today")})
    print("storage:", out.get("storage"))
    print("fps:", out.get("fps"))
    print("shots:", out.get("shots"))
    if out.get("exception"):
        print("exception:", out["exception"])
    print("results:", RESULTS)
    return 0 if out["ok"] else 1

if __name__ == "__main__":
    sys.exit(main())

"""Run after npm run build. Requires Python Playwright and Chromium."""
import os
import re
import subprocess
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "http://127.0.0.1:4184"


@contextmanager
def server():
    proc = subprocess.Popen(
        ["node", "scripts/serve.mjs"], cwd=ROOT, env={**os.environ, "PORT":"4184"},
        stdout=subprocess.PIPE, text=True,
    )
    try:
        if proc.stdout.readline().strip() != ORIGIN:
            raise RuntimeError("Failed to start test server on port 4184")
        yield proc
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        proc.stdout.close()


def pan_test(page, rotated=False):
    # Compare the on-screen positions across a round trip, including canvas repaints.
    result = page.evaluate("""async rotated => {
      const {RailMap} = await import('./src/map.js')
      const canvas = document.getElementById('map')
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const orig = RailMap.prototype.move
      let map
      RailMap.prototype.move = function(...args){ map = this; return orig.apply(this,args) }
      canvas.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight'}))
      RailMap.prototype.move = orig
      await frame()
      const initial={...map.state.view}
      if(rotated) {
        map.state.north=false
        map.state.english=true
        map.state.view.a=0.6
        map.render()
      }
      await frame()
      const anchor=map.world(190,440)
      const view={...map.state.view}
      const draw=map.draw, samples=[], reasons=[]
      let renderCount=0, renderMs=0
      map.draw=function(){
        const t=performance.now()
        draw.call(map)
        renderMs+=performance.now()-t
        renderCount++
      }
      function positions(){
        const rect=canvas.getBoundingClientRect()
        const dx=rect.left+(rect.width-innerWidth)/2
        const dy=rect.top+(rect.height-innerHeight)/2
        return new Map(map.labels.filter(a=>!a[4].edges).map(([x,y,X,Y,s])=>[s.id,[x+dx,y+dy,X+dx,Y+dy,s.name]]))
      }
      let previous=positions(),changes=0,checks=0,px=0,py=0
      for(let i=1;i<=48;i++){
        const x=(i<=24?i:48-i)*10, y=x*0.6
        const t=performance.now()
        map.move(anchor,190+x,440+y,view.z,view.a)
        const cost=performance.now()-t
        await frame()
        const now=positions()
        for(const [id,[a,b,c,d,name]] of previous){
          const X=a+x-px, Y=b+y-py
          if(X<20||Y<120||c+x-px>innerWidth-24||d+y-py>innerHeight-115)continue
          checks++
          const p=now.get(id)
          if(!p||Math.hypot(p[0]-X,p[1]-Y)>0.75){
            changes++
            if(reasons.length<3)reasons.push([i,name])
          }
        }
        samples.push(cost)
        previous=now;px=x;py=y
      }
      map.draw=draw
      // Hold test-only access until the pointer events and hit test complete.
      window.testRailMap = {map,initial}
      return {rotated,frames:samples.length,renderCount,checks,changes,reasons,
        jsMs:Math.round(renderMs+samples.reduce((a,b)=>a+b,0))}
    }""", rotated)
    print("Pan regression:", result, flush=True)
    assert result["checks"] > 200 and result["changes"] == 0, result
    assert result["renderCount"] < result["frames"] / 2, result
    # Drive an actual touch drag before tapping the translated station label.
    session = page.context.new_cdp_session(page)
    try:
        for step in range(7):
            session.send("Input.dispatchTouchEvent", {
                "type": "touchStart" if step == 0 else "touchMove",
                "touchPoints": [{"x": 148 + step * 8, "y": 380 + step * 4}],
            })
        session.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]})
    finally:
        session.detach()
    target = page.evaluate("""() => {
      const m=window.testRailMap.map
      const box=m.canvas.getBoundingClientRect()
      const dx=box.left+(box.width-innerWidth)/2, dy=box.top+(box.height-innerHeight)/2
      const hit=m.labels.find(([x,y,X,Y,s])=>!s.edges && x+dx>55 && X+dx<305 && y+dy>245 && Y+dy<570)
      if(!hit) throw Error('Missing station tap target')
      const [x,y,X,Y,s]=hit
      return {name:s.name,x:dx+(x+X)/2,y:dy+(y+Y)/2,dx,dy}
    }""")
    assert abs(target["dx"]) + abs(target["dy"]) > 10, target
    page.touchscreen.tap(round(target["x"]),round(target["y"]))
    expect(page.locator("#sheet h2")).to_contain_text(target["name"])
    page.locator('#sheet [data-act="close"]').tap()
    page.evaluate("""async () => {
      const {map,initial}=window.testRailMap
      map.state.north=true
      map.state.english=false
      map.state.view=initial
      map.render()
      delete window.testRailMap
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }""")
    print("PASS: tapped",target["name"],"after a touch drag",flush=True)


def smoke(browser, proc):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, is_mobile=True,
        has_touch=True, device_scale_factor=2, locale="ja-JP", timezone_id="Asia/Tokyo",
    )
    page = ctx.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def action(name, item=None):
        suffix = '' if item is None else f'[data-id="{item}"]'
        return page.locator(f'[data-act="{name}"]{suffix}')

    def search(query, result, kind):
        page.locator("#search").tap()
        page.locator("#query").fill(query)
        action(kind).filter(has=page.get_by_text(result, exact=True)).first.tap()
        expect(page.locator("#sheet h2")).to_contain_text(result)

    def ready():
        expect(page.locator("#load")).to_be_hidden(timeout=20000)
        expect(page.locator("#map")).to_be_visible()
        page.wait_for_function("() => !!navigator.serviceWorker.controller")

    try:
        page.goto(ORIGIN + "/")
        ready()
        page.wait_for_load_state("networkidle")
        pan_test(page)
        pan_test(page, rotated=True)
        search("銀座線", "銀座線", "findLine")
        action("record").tap()
        page.locator("#from").select_option(label="渋谷")
        page.locator("#to").select_option(label="銀座")
        expect(page.locator("#ways")).to_contain_text(re.compile(r"8\s*区間"))
        page.locator("#date").fill("2024-03-01")
        action("routeSave").tap()
        expect(page.locator("#sheet")).to_contain_text(re.compile(r"8\s*/\s*18"))
        action("close").tap()
        search("銀座", "銀座", "findStation")
        expect(action("visit")).to_have_text("訪問済みにする")
        action("visit").tap()
        expect(action("visit")).to_have_text("訪問済み")
        action("close").tap()
        print("PASS: saved eight Ginza line sections and a separate station visit", flush=True)

        action("menu").tap()
        action("offline").tap()
        for group in ("map", "history"):
            expect(action("save", group)).to_be_visible()
            action("save", group).tap()
            expect(action("remove", group)).to_be_visible(timeout=40000)
        action("close").tap()
        print("PASS: nationwide and historical downloads were opt-in", flush=True)

        # Stop the origin as well: the service worker cannot fall back to localhost.
        ctx.set_offline(True)
        proc.terminate()
        proc.wait(timeout=5)
        page.reload(wait_until="domcontentloaded")
        ready()
        search("銀座線", "銀座線", "findLine")
        expect(page.locator("#sheet")).to_contain_text(re.compile(r"8\s*/\s*18"))
        action("close").tap()
        search("銀座", "銀座", "findStation")
        expect(action("visit")).to_have_text("訪問済み")
        action("close").tap()
        search("桑名", "桑名", "findStation")
        action("close").tap()
        print("PASS: offline reload, search, previous ride and visit", flush=True)

        action("time").tap()
        year = page.locator('#sheet input[type="range"]')
        year.press("Home")
        year.press("ArrowRight")
        expect(page.locator("#yearText")).to_contain_text("2021")
        action("applyYear").tap()
        expect(page.locator("#flag")).to_contain_text("2021", timeout=20000)
        search("御茶ノ水", "御茶ノ水", "findStation")
        expect(action("visit")).to_have_count(0)
        action("close").tap()
        page.locator('#dock [data-act="home"]').tap()
        expect(page.locator("#flag")).to_be_hidden()
        print("PASS: historical year and return to the current map offline", flush=True)
        if errors:
            raise AssertionError(errors)
    except Exception:
        print("Page text at failure:", page.locator("body").inner_text(timeout=3000)[:700])
        print("Page exceptions:", errors)
        raise
    finally:
        ctx.close()


if __name__ == "__main__":
    with server() as proc, sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        try:
            smoke(browser, proc)
        finally:
            browser.close()

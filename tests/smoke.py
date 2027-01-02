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
      const idle=async()=>{
        const deadline=performance.now()+5000
        while(map.frame || map.busy || map.pending || !map.paintOrigin || map.motionFrame) {
          if(performance.now()>deadline)throw Error('Map renderer did not settle')
          await frame()
        }
      }
      await idle()
      const initial={...map.state.view}
      if(rotated) {
        map.state.north=false
        map.state.english=true
        map.state.view.a=0.6
        map.render()
      }
      await frame()
      await idle()
      const anchor=map.world(190,440)
      const view={...map.state.view}
      const draw=map.draw, samples=[], reasons=[]
      let renderCount=0, renderMs=0
      map.draw=function(...args){
        const t=performance.now()
        draw.apply(map,args)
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
        const x=(i<=24?i:48-i)*26, y=x*0.6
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
      map.settle()
      await idle()
      map.draw=draw
      // Hold test-only access until the pointer events and hit test complete.
      window.testRailMap = {map,initial,idle}
      return {rotated,worker:!!map.worker,frames:samples.length,renderCount,checks,changes,reasons,
        jsMs:Math.round(renderMs+samples.reduce((a,b)=>a+b,0))}
    }""", rotated)
    print("Pan regression:", result, flush=True)
    assert result["checks"] > 200 and result["changes"] == 0, result
    assert 0 < result["renderCount"] <= 8, result
    assert result['worker'] == (os.environ.get('TEST_NO_WORKER') != '1'), result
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
    tap_label(page, after_drag=True)
    pinch_test(page, rotated)
    tap_label(page)
    if not rotated and result["worker"]:
        large_motion_test(page)
    if not rotated:
        station_density_test(page)
        platform_test(page)
        corridor_test(page)
    page.evaluate("""async () => {
      const {map,initial,idle}=window.testRailMap
      map.state.north=true
      map.state.english=false
      map.state.view=initial
      map.render()
      await idle()
      delete window.testRailMap
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }""")


def station_density_test(page):
    result = page.evaluate("""async () => {
      const {map,idle}=window.testRailMap
      const names=async (lon,lat,z)=>{
        map.state.view={lon,lat,z,a:0}
        map.render()
        await idle()
        const labels=map.labels.filter(([x,y,X,Y,s])=>!s.edges &&
          x+X>0 && x+X<innerWidth*2 && y+Y>0 && y+Y<innerHeight*2)
        for(const [i,[x,y,X,Y,s]] of labels.entries()) {
          for(const [u,v,U,V,d] of labels.slice(0,i)){
            if(x<U && X>u && y<V && Y>v)throw Error('Overlapping labels: '+s.name+' / '+d.name)
          }
        }
        return labels.map(([x,y,X,Y,s])=>s.name)
      }
      const bay=await names(136.85,35.022,9.17)
      await names(137.45,35.022,9.17)
      const back=await names(136.85,35.022,9.17)
      if(bay.join()!==back.join())throw Error('Ise Bay station names changed during a pan')
      return {bay, region:(await names(136.85,35.022,8.45)).length,
        aroundNagoya:(await names(136.89,35.17,10.3)).length,
        sapporo:await names(141.36,43.05,8.8),
        tokyo:(await names(139.73,35.657,9.17)).length}
    }""")
    assert {"名古屋", "岐阜", "大垣", "亀山", "犬山", "伊勢中川", "中部国際空港"} <= set(result["bay"]), result
    assert "神戸" not in result["bay"] and 20 <= len(result["bay"]) <= 45, result
    assert result["region"] >= 15 and result["aroundNagoya"] >= 20, result
    assert {"札幌", "小樽"} <= set(result["sapporo"]), result
    assert 22 <= result["tokyo"] <= 70, result
    print("Station labels:", {k:len(v) if isinstance(v,list) else v for k,v in result.items()}, flush=True)


def corridor_test(page):
    # Measure distance to the same shifted polylines used by touch hit testing.
    result = page.evaluate("""async () => {
      const {map,idle}=window.testRailMap
      const show=async(lon,lat,z,a=0)=>{
        map.state.view={lon,lat,z,a}
        map.render()
        await idle()
      }
      const gap=(station,line)=>{
        const p=map.paths
        const stops=map.stops.filter(([x,y,s])=>s.id===station)
        if(!stops.length)throw Error('Missing stop '+station)
        let min=Infinity
        for(let i=0;i<p.length;) {
          const e=map.geoms[p[i++]], n=p[i++], end=i+n
          if(e.line.id===line)for(let j=i;j+3<end;j+=2) {
            const u=p[j+2]-p[j], v=p[j+3]-p[j+1]
            for(const [x,y] of stops) {
              const dx=x-p[j], dy=y-p[j+1]
              const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(u*u+v*v||1)))
              min=Math.min(min,Math.hypot(dx-t*u,dy-t*v))
            }
          }
          i=end
        }
        if(!Number.isFinite(min))throw Error('Missing line '+line)
        return min
      }
      const gaps=[]
      for(const angle of [0,0.6]){
        await show(136.9452,35.1906,15.2,angle)
        const names=map.labels.filter(a=>a[4].name==='ナゴヤドーム前矢田')
        if(names.length!==1)throw Error('Expected one name for both Yada stops')
        gaps.push(gap('s5389','l9ce3ae91'),gap('s5392','lca036c68'))
        if(gap('s5389','lca036c68')>1 || gap('s5392','l9ce3ae91')>1)
          throw Error('Yada marker off its own route')
        await show(135.49253,34.70987,15.2,angle)
        gaps.push(gap('s7026','lea2e37fa'))
        await show(139.90055,35.75751,14.5,angle)
        gaps.push(gap('s3229','l4c271322'))
      }
      return gaps
    }""")
    assert min(result)>4, result
    print("PASS: separate tracks and stops in Nagoya, Osaka and Chiba", flush=True)


def platform_test(page):
    def tap_platform(name, point, zoom, public_only=False):
        # Center on an independent track coordinate so a nearby label cannot mask a missing stop.
        target = page.evaluate("""async ([name, lon, lat, z, publicOnly]) => {
          const {map,idle}=window.testRailMap
          if(publicOnly)map.state.kinds=['公営']
          map.state.view={lon,lat,z,a:0}
          map.render()
          await idle()
          const stops=map.stops.filter(([x,y,s])=>s.name===name)
          const near=([x,y])=>Math.hypot(x-map.w/2,y-map.h/2)<10
          if(publicOnly && !stops.every(near))throw Error('Hidden JR stop remains at '+name)
          if(name==='鶴舞' && !map.labels.some(([x,y,X,Y,s])=>s.name===name &&
            x>=0 && X<=map.w && y>=0 && Y<=map.h))throw Error('No station name at '+name)
          return stops.find(near)?.slice(0,2)
        }""", [name, *point, zoom, public_only])
        assert target, (name, point, zoom, public_only)
        # Consecutive taps at the screen center within 280ms trigger double-tap zoom.
        page.wait_for_timeout(300)
        page.touchscreen.tap(round(target[0]), round(target[1]))
        expect(page.locator("#sheet")).to_be_visible()
        expect(page.locator("#sheet h2")).to_contain_text(name)
        if name == "鶴舞":
            expect(page.locator("#sheet")).to_contain_text("鶴舞線")
            expect(page.locator("#sheet")).not_to_contain_text("3号線")
        page.locator('#sheet [data-act="close"]').tap()

    subway, jr = (136.91525, 35.15615), (136.91818, 35.157)
    for zoom in (13.5, 15.2, 17.5):
        tap_platform("鶴舞", jr, zoom)
        tap_platform("鶴舞", subway, zoom)
    tap_platform("武蔵小杉", (139.66336, 35.57467), 17.5)  # Distant Yokosuka Line platforms.
    kinds = page.evaluate("window.testRailMap.map.state.kinds")
    try:
        for zoom in (13.5, 15.2, 17.5):  # At maximum zoom the JR point is outside the viewport.
            tap_platform("鶴舞", subway, zoom, public_only=True)
    finally:
        page.evaluate("kinds=>{window.testRailMap.map.state.kinds=kinds}", kinds)
    print("PASS: separate platform taps at Tsurumai and Musashi-Kosugi, including filters", flush=True)


def large_motion_test(page):
    result = page.evaluate("""async () => {
      const {map:m,idle}=window.testRailMap
      await idle()
      const frame=()=>new Promise(requestAnimationFrame)
      const view={...m.state.view}
      const anchor=m.world(145,380)
      const times=[]
      let last=await frame()
      const check=async()=>{
        const time=await frame()
        times.push(time-last)
        last=time
        const r=m.canvas.getBoundingClientRect(), b=m.backdrop.getBoundingClientRect()
        if([r,b].every(rect=>rect.left>0.5||rect.top>0.5||
                          rect.right<innerWidth-0.5||rect.bottom<innerHeight-0.5))
          throw Error('Large motion left the screen uncovered')
        if(!m.stage.contains(document.elementFromPoint(30,190)))
          throw Error('Map input surface shrank with the image')
      }
      // A rapid reversal and a tenfold reduction without waiting for the worker.
      for(let i=1;i<=48;i++){
        const n=Math.min(i,48-i)
        m.move(anchor,145+n*60,380+n*20,view.z,view.a)
        await check()
      }
      m.settle()
      await idle()
      last=await frame()
      for(let i=1;i<=48;i++){
        m.move(anchor,145,380,view.z-i/14,view.a)
        await check()
      }
      m.settle()
      await idle()
      if(m.preview || m.canvas.width!==m.fullWidth || !m.backdrop.hidden ||
         Math.abs(m.paintOrigin.z-m.state.view.z)>0.001 || !m.worker)
        throw Error('Final frame did not settle at full resolution')
      return {frames:times.length, worstMs:Math.round(Math.max(...times)),
              over24ms:times.filter(x=>x>24).length}
    }""")
    print("Large drag and zoom regression:", result, flush=True)


def tap_label(page, after_drag=False):
    target = page.evaluate("""() => {
      const m=window.testRailMap.map
      const box=m.canvas.getBoundingClientRect()
      const dx=box.left+(box.width-innerWidth)/2, dy=box.top+(box.height-innerHeight)/2
      const hit=m.labels.find(([x,y,X,Y,s])=>!s.edges && x+dx>55 && X+dx<305 && y+dy>245 && Y+dy<570)
      if(!hit) throw Error('Missing station tap target')
      const [x,y,X,Y,s]=hit
      return {name:s.name,x:dx+(x+X)/2,y:dy+(y+Y)/2,dx,dy}
    }""")
    if after_drag:
        assert abs(target["dx"]) + abs(target["dy"]) > 10, target
    page.touchscreen.tap(round(target["x"]),round(target["y"]))
    expect(page.locator("#sheet h2")).to_contain_text(target["name"])
    page.locator('#sheet [data-act="close"]').tap()
    print("PASS: tapped", target["name"], "after drag" if after_drag else "after pinch", flush=True)


def pinch_test(page, rotated):
    # Check actual screen geometry at each step, not just the camera's target zoom.
    page.evaluate("""async () => {
      await new Promise(requestAnimationFrame)
      const test=window.testRailMap, m=test.map
      await test.idle()
      const anchor=m.world(160,390), initial={...m.state.view}
      test.draw=m.draw
      test.paints=0
      m.draw=function(...args){ test.paints++; return test.draw.apply(this,args) }
      test.check=async ([x,y,dx,dy])=>{
        await new Promise(requestAnimationFrame)
        const o=m.paintOrigin, matrix=new DOMMatrix(getComputedStyle(m.canvas).transform)
        const k=2**o.z*256/360, co=Math.cos(o.a)*k, si=Math.sin(o.a)*k
        const u=anchor[0]-o.lon, v=anchor[1]-o.cy
        const p=matrix.transformPoint({x:u*co-v*si,y:u*si+v*co})
        const error=Math.hypot(p.x+m.w/2-x,p.y+m.h/2-y)
        const z=initial.z+Math.log2(Math.hypot(dx,dy)/60)
        const a=initial.a+(m.state.north?0:Math.atan2(dy,dx))
        if(error>1 || Math.abs(o.z+Math.log2(Math.hypot(matrix.a,matrix.b))-z)>.005 ||
           Math.cos(o.a+Math.atan2(matrix.b,matrix.a)-a)<.99999)
          throw Error('Pinch lost its anchor, scale or heading: '+[x,y,error,z,a])
        const inverse=matrix.inverse()
        for(const x of [-m.w/2,m.w/2]) for(const y of [-m.h/2,m.h/2]){
          const q=inverse.transformPoint({x,y})
          if(Math.abs(q.x)<=m.canvas.clientWidth/2+1 && Math.abs(q.y)<=m.canvas.clientHeight/2+1)continue
          const b=m.backdrop
          const behind=new DOMMatrix(getComputedStyle(b).transform).inverse().transformPoint({x,y})
          if(b.hidden || !b.width || Math.abs(behind.x)>b.clientWidth/2 || Math.abs(behind.y)>b.clientHeight/2)
            throw Error('Pinch exposed a blank corner')
        }
      }
    }""")
    session = page.context.new_cdp_session(page)

    def touch(kind, *points):
        session.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": list(points)})

    try:
        # Expand to 2x, then shrink below the initial scale with a moving midpoint.
        for step in range(25):
            x, y = 160 + step, 390 - step
            dx, dy = (60 + 5 * step if step <= 12 else 120 - 7 * (step - 12)), step
            a = {"x": x + dx, "y": y + dy, "id": 1}
            b = {"x": x - dx, "y": y - dy, "id": 2}
            touch("Start" if not step else "Move", a, b)
            page.evaluate("args => window.testRailMap.check(args)", [x, y, dx, dy])
        # Lifting one finger must not change the anchor for the remaining one.
        touch("End", a)
        touch("Move", {**b, "x": b["x"] + 17, "y": b["y"] + 11})
        final = [x + 17, y + 11, dx, dy]
        page.evaluate("args => window.testRailMap.check(args)", final)
        touch("Cancel" if rotated else "End")
    finally:
        session.detach()
    page.wait_for_function("""() => {
      const m=window.testRailMap.map, o=m.paintOrigin, v=m.state.view
      return Math.abs(o.z-v.z)<1e-6 && Math.abs(o.a-v.a)<1e-6
    }""", timeout=2000)
    paints = page.evaluate("""async args => {
      const t=window.testRailMap
      await t.idle()
      await t.check(args)
      t.map.draw=t.draw
      return t.paints
    }""", final)
    print("Pinch regression: rotated", rotated, "full paints", paints, "for 24 steps", flush=True)
    assert paints < 12, paints
    expect(page.locator("#sheet")).to_be_hidden()


def smoke(browser, proc):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, is_mobile=True,
        has_touch=True, device_scale_factor=2, locale="ja-JP", timezone_id="Asia/Tokyo",
    )
    page = ctx.new_page()
    if os.environ.get('TEST_NO_WORKER') == '1':
        page.add_init_script("window.Worker=undefined")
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

    def shared_view():
        action("menu").tap()
        action("share").tap()
        url = page.locator("#url").input_value()
        action("close").tap()
        return url

    mode_bar = page.locator("#map-mode")

    def open_stats():
        action("menu").tap()
        expect(action("stats")).to_contain_text("乗りつぶし")
        action("stats").tap()

    def finish_mode():
        # Reading the camera via the share sheet also checks that closing a
        # secondary sheet does not cancel an explicitly selected map mode.
        view = shared_view()
        done = mode_bar.locator('[data-act="home"]')
        expect(done).to_have_text("完了")
        done.tap()
        expect(mode_bar).to_be_hidden()
        assert shared_view() == view

    try:
        page.goto(ORIGIN + "/")
        ready()
        page.wait_for_load_state("networkidle")
        expect(page.locator("#dock")).to_have_count(0)
        expect(mode_bar).to_be_hidden()
        initial_view = shared_view()
        open_stats()
        expect(page.locator("#sheet")).to_contain_text("乗車を記録")
        expect(action("rideMap")).to_be_hidden()
        action("close").tap()
        expect(mode_bar).to_be_hidden()
        assert shared_view() == initial_view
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

        open_stats()
        expect(action("rideMap")).to_be_visible()
        action("close").tap()
        expect(mode_bar).to_be_hidden()
        open_stats()
        action("rideMap").tap()
        expect(mode_bar).to_be_visible()
        expect(mode_bar).to_contain_text("乗りつぶしマップ")
        page.locator("#map").press("ArrowRight")
        finish_mode()
        print("PASS: statistics leave the map alone and only explicit rides mode shows Done", flush=True)

        action("search").tap()
        expect(action("city")).to_have_text("全国 札幌 仙台 東京 横浜 名古屋 京都 大阪 広島 福岡 那覇".split())
        action("city", "名古屋").tap()
        page.locator("#map").press("ArrowRight")  # Save a custom center and fractional zoom.
        saved = shared_view()
        assert saved.endswith(",12.40"), saved
        action("starred").tap()
        action("addArea").tap()
        page.locator("#placeName").fill("名古屋周辺")
        action("savePlace").tap()
        expect(page.locator("#sheet")).to_be_hidden()
        action("search").tap()
        action("city", "仙台").tap()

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
        for source in ("search", "starred"):
            assert shared_view() != saved
            action(source).tap()
            action("placeGo").filter(has_text="名古屋周辺").tap()
            expect(page.locator("#sheet")).to_be_hidden()
            assert shared_view() == saved, source
            action("search").tap()
            action("city", "東京").tap()
        print("PASS: offline favorite area restores center and zoom from search and favorites", flush=True)
        for query, names in [("名古屋", ["名古屋", "近鉄名古屋", "名鉄名古屋"]), ("四日市", ["近鉄四日市", "四日市"])]:
            page.locator("#search").tap()
            page.locator("#query").fill(query)
            for i, name in enumerate(names):
                expect(page.locator("#sheet .row b").nth(i)).to_have_text(name)
            action("close").tap()
        search("阪急京都線", "京都線", "findLine")
        expect(page.locator("#sheet")).to_contain_text("大阪梅田")
        expect(action("station","s7026")).to_have_count(0)
        action("close").tap()
        search("4号線名城線", "名城線", "findLine")
        expect(page.locator("#sheet")).to_contain_text("28駅")
        action("close").tap()
        search("３号線鶴舞線", "鶴舞線", "findLine")
        expect(page.locator("#sheet h2")).not_to_contain_text("3号線")
        action("close").tap()
        search("後楽園", "後楽園", "findStation")
        expect(action("guide")).to_have_attribute("aria-selected", "true")
        expect(page.locator("#page-guide")).to_be_visible()
        expect(page.locator('#sheet [role="tab"]')).to_have_count(3)
        action("guide").press("ArrowRight")
        expect(action("stationTab", "walk")).to_be_focused()
        expect(page.locator("#page-walk")).to_be_visible()
        expect(action("station", "s3529")).to_contain_text("春日")
        action("station", "s3529").tap()
        expect(page.locator("#sheet h2")).to_contain_text("春日")
        expect(action("guide")).to_have_attribute("aria-selected", "true")
        expect(page.locator("#page-guide")).to_be_visible()
        action("stationTab", "walk").tap()
        expect(action("station", "s3542")).to_contain_text("後楽園")
        action("close").tap()
        print("PASS: offline Korakuen and Kasuga walking transfer in both directions", flush=True)
        search("銀座線", "銀座線", "findLine")
        expect(page.locator("#sheet")).to_contain_text(re.compile(r"8\s*/\s*18"))
        action("close").tap()
        search("銀座", "銀座", "findStation")
        expect(action("visit")).to_have_text("訪問済み")
        action("close").tap()
        search("T10", "鶴舞", "findStation")
        expect(page.locator('#sheet [role="tab"]')).to_have_count(2)
        expect(action("guide")).to_have_text("時刻表・駅情報")
        expect(page.locator("#page-guide")).to_be_visible()
        expect(page.locator("#page-routes")).to_be_hidden()
        for code in ("T10", "CF02"):
            expect(page.locator("#page-guide .badge").filter(has_text=code)).to_be_visible()
        expect(page.locator("#official-links")).to_be_in_viewport()
        expect(action("guide")).to_have_attribute("aria-selected", "true")
        action("visit").tap()
        expect(action("visit")).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#official-links")).to_be_in_viewport()
        action("visit").tap()
        action("guide").press("End")
        expect(action("stationTab", "routes")).to_have_attribute("aria-selected", "true")
        expect(page.locator("#page-routes")).to_be_visible()
        action("stationTab", "routes").press("Home")
        expect(action("guide")).to_be_focused()
        expect(page.locator('#page-guide a[href*="kotsu.city.nagoya.jp"]')).to_be_visible()
        expect(page.locator('#page-guide a[href*="jr-central.co.jp"]')).to_be_visible()
        action("close").tap()
        search("M22", "後楽園", "findStation")
        expect(page.locator('#sheet a[href*="tokyometro.jp/station/korakuen/"]')).to_have_count(1)
        action("close").tap()
        search("JR宝塚線", "JR宝塚線", "findLine")
        expect(page.locator("#sheet")).to_contain_text("JR-G47")
        expect(page.locator("#sheet")).to_contain_text("篠山口")
        action("close").tap()
        print("PASS: offline T10, CF02, M22, JR-G47 and official station links", flush=True)
        search("E39", "津", "findStation")
        expect(page.locator("#page-guide .badge.solid").filter(has_text="E39")).to_have_css('background-color','rgb(27, 61, 176)')
        expect(page.locator('#sheet a[href*="kintetsu.co.jp"]')).to_have_attribute(
            "href", "https://www.kintetsu.co.jp/station/station_info/station17010.html")
        action("close").tap()
        search("桑名", "桑名", "findStation")
        action("close").tap()
        search("名古屋線", "名古屋線", "findLine")
        page.locator("#sheet details.colors summary").tap()
        expect(page.locator("#sheet details.colors a").first).to_have_attribute(
            "href", "https://www.kintetsu.co.jp/station/index.html")
        action("close").tap()
        print("PASS: offline reload, previous ride, visit, Kintetsu colors, E39 and station link", flush=True)

        action("layers").tap()
        action("time").tap()
        year = page.locator('#sheet input[type="range"]')
        year.press("Home")
        year.press("ArrowRight")
        expect(page.locator("#yearText")).to_contain_text("2021")
        action("applyYear").tap()
        expect(mode_bar).to_be_visible(timeout=20000)
        expect(mode_bar).to_contain_text("2021")
        search("御茶ノ水", "御茶ノ水", "findStation")
        expect(action("visit")).to_have_count(0)
        action("close").tap()
        expect(mode_bar).to_contain_text("2021")
        finish_mode()

        action("layers").tap()
        action("time").tap()
        action("compare", "1").tap()
        year.press("End")
        action("applyYear").tap()
        expect(mode_bar).to_be_visible(timeout=20000)
        expect(mode_bar).to_contain_text("2024")
        action("layers").tap()
        action("time").tap()
        year.press("Home")
        expect(page.locator("#yearText")).to_contain_text("2020")
        action("close").tap()
        expect(mode_bar).to_contain_text("2024")
        finish_mode()
        print("PASS: past map, overlay and return to the current map offline", flush=True)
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

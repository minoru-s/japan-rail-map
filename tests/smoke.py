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

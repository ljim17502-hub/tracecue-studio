"""Optional local Chromium end-to-end check, with synthetic media only."""
import io
import json
import os
from pathlib import Path
import wave

from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
studio=(root/"vsum"/"studio_assets"/"index.html").as_uri()

def file(name, payload):
    return {"name":name,"mimeType":"application/json","buffer":json.dumps(payload).encode()}


with sync_playwright() as playwright:
    kwargs = {}
    if os.environ.get("CHROMIUM_PATH"):
        kwargs["executable_path"] = os.environ["CHROMIUM_PATH"]
    browser = playwright.chromium.launch(**kwargs)
    page=browser.new_page(viewport={"width":1440,"height":970},accept_downloads=True)
    errors=[]
    network=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:network.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.goto(studio)
    page.keyboard.press("Tab")
    expect(page.locator(".skip")).to_be_focused()
    page.locator("[id=demo]").click()
    expect(page.locator(".row")).to_have_count(4)
    page.locator("#query").fill("FrameFlo")
    expect(page.locator(".row")).to_have_count(2)
    page.locator("#query").clear()
    page.locator("#termsTab").click()
    expect(page.locator(".termRow")).to_have_count(3)
    page.locator("select").nth(0).select_option("apply")
    page.locator("select").nth(2).select_option("keep")
    with page.expect_download() as d:
        page.locator("#download").click()
    copied=json.loads(Path(d.value.path()).read_text())
    assert "FrameFlow" in copied["segments"][0]["text"] and "FrameFlo" in copied["segments"][3]["text"]
    if os.environ.get("TRACE_SCREENSHOT"):
        page.screenshot(path=os.environ["TRACE_SCREENSHOT"],full_page=True)
    page.locator("#segments").set_input_files(file("bad.json",{}))
    expect(page.locator("#status")).to_contain_text("未能打开")
    page.locator("#segments").set_input_files(file("test.json",{"segments":[{"start":2,"end":3,"text":"<b>Neutral</b>"}]}))
    expect(page.locator(".row")).to_have_count(1)
    assert page.locator(".row b").count()==0
    page.locator("#corrections").set_input_files(file("corrections.json",{"files":[{"corrections":[{"sec":2,"surface":"Neutral","replacement":"Correct"}]}]}))
    expect(page.locator(".termRow")).to_have_count(1)
    page.locator("#transcriptTab").click()
    buf=io.BytesIO()
    with wave.open(buf,"wb") as wav:
        wav.setparams((1,2,8000,32000,"NONE","not compressed"))
        wav.writeframes(b"\x00\x00"*32000)
    page.locator("#media").set_input_files({"name":"tone.wav","mimeType":"audio/wav","buffer":buf.getvalue()})
    expect(page.locator("#status")).to_contain_text("媒体已载入")
    page.locator(".row .stamp").click()
    assert abs(page.locator("#player").evaluate("(v) => v.currentTime")-2)<.05
    assert not errors and not network,(errors,network)
    for width,height in [(390,840),(320,720)]:
        page.set_viewport_size({"width":width,"height":height})
        page.locator("#demo").click()
        page.locator("#termsTab").click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(page.locator("select").first).to_be_visible()
        if width==390 and os.environ.get("TRACE_MOBILE_SHOT"):
            page.screenshot(path=os.environ["TRACE_MOBILE_SHOT"],full_page=True)
    browser.close()
print("OK Studio browser import, review, export, media seeking, keyboard, privacy and mobile layout")

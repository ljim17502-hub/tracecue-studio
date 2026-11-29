"""Offline Chromium check for replacing the transcript of a paired take."""
import io
import json
import math
import os
from pathlib import Path
import struct
import wave

from playwright.sync_api import expect, sync_playwright

studio = (Path(__file__).resolve().parents[1] / "vsum/studio_assets/index.html").as_uri()


def transcript(name, sec, *, outside=False):
    rows = [{"start": sec, "end": sec + 1, "text": name + " only"}]
    if outside:
        rows.append({"start": 8, "end": 9, "text": "Out of range"})
    return {"name": name + ".json", "mimeType": "application/json",
            "buffer": json.dumps({"segments": rows}).encode()}


def tone(name, hz):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setparams((1, 2, 8000, 64000, "NONE", "not compressed"))
        wav.writeframes(b"".join(struct.pack("<h", round(1000 * math.sin(2 * math.pi * hz * i / 8000)))
                                 for i in range(64000)))
    return {"name": name + ".wav", "mimeType": "audio/wav", "buffer": buf.getvalue()}


with sync_playwright() as playwright:
    path = os.environ.get("CHROMIUM_PATH")
    browser = playwright.chromium.launch(**({"executable_path": path} if path else {}))
    for width in (1440, 390):
        page = browser.new_page(viewport={"width": width, "height": 840}, accept_downloads=True)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(studio)
        status, player = page.locator("#status"), page.locator("#player")
        segments, media = page.locator("#segments"), page.locator("#media")

        def seek(sec, row=0):
            page.locator(".row .stamp").nth(row).click()
            expect(status).to_contain_text("已定位")
            assert abs(player.evaluate("(v) => v.currentTime") - sec) < .05

        # Loading the media first remains supported for a fresh workspace.
        media.set_input_files(tone("A", 440))
        expect(status).to_contain_text("媒体已载入")
        a_url = player.get_attribute("src")
        segments.set_input_files(transcript("A", 2))
        expect(status).to_contain_text("A.json")
        seek(2)
        segments.set_input_files({"name": "bad.json", "mimeType": "application/json", "buffer": b"{"})
        expect(status).to_contain_text("未能打开")
        segments.set_input_files([])
        assert player.get_attribute("src") == a_url
        seek(2)

        # Queue two file reads, then complete the earlier one last.
        page.evaluate("""() => {
          const text = File.prototype.text;
          File.prototype.text = function () {
            if (this.name !== 'older.json') return text.call(this);
            return new Promise((resolve) => { window.finishOlder = () => text.call(this).then(resolve); });
          };
        }""")
        segments.set_input_files(transcript("older", 4))
        page.wait_for_function("typeof window.finishOlder === 'function'")
        segments.set_input_files(transcript("B", 3, outside=True))
        expect(page.locator(".row .copy").first).to_have_text("B only")
        page.evaluate("() => window.finishOlder()")
        expect(player).to_be_hidden()
        assert player.get_attribute("src") is None
        expect(page.locator("#filename")).to_be_empty()
        player.dispatch_event("loadedmetadata")  # A late metadata signal must not restore the pairing.
        expect(status).to_contain_text("重新选择")
        expect(page.locator(".row .copy").first).to_have_text("B only")
        page.locator(".row .stamp").first.click()
        expect(status).to_contain_text("请先载入")
        assert player.evaluate("(v) => v.currentTime") == 0
        with page.expect_download() as download:
            page.locator("#download").click()
        exported = json.loads(Path(download.value.path()).read_text())
        assert exported["segments"][0]["text"] == "B only"

        media.set_input_files(tone("B", 660))
        expect(status).to_contain_text("媒体已载入")
        assert player.get_attribute("src") != a_url
        seek(3)
        page.locator(".row .stamp").nth(1).click()
        expect(status).to_contain_text("超出媒体长度")
        assert player.evaluate("(v) => v.currentTime") == 3
        page.locator("#demo").click()
        expect(player).to_be_hidden()
        expect(status).to_contain_text("合成转写")
        assert not errors, errors
        page.close()
    browser.close()
print("OK Studio media pairing, async transcript replacement and local export at two viewport widths")

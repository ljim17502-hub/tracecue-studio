# Upstream vsum command-line reference

TraceCue Studio derives from [mudwing-chen/vsum](https://github.com/mudwing-chen/vsum/tree/99ee8bccbb9d9c788cab989042714b8b4e8e76b7). The original copyright and [MIT license](LICENSE) are retained. The examples in this release use synthetic text; original media or transcript samples are not included.

The [pinned original guide](https://github.com/mudwing-chen/vsum/blob/99ee8bccbb9d9c788cab989042714b8b4e8e76b7/README.en.md) documents the inherited command-line tools. Use the [TraceCue Studio checkout installation](README.md#用自己的素材) for this derivative. The `vsum` command is an alias, not the name to install from a registry.

## Review candidates from OCR

From the local TraceCue Studio checkout, use `python -m pip install -e '.[ocr]'` if you need OCR. FFmpeg must be on PATH. For a single existing result directory:

```bash
tracecue ocr ./review-out
tracecue fix ./review-out --from-ocr ./review-out/ocr.json
tracecue studio
```

Open that result's `segments.json` and import its `corrections.json` in Studio. Keep `fix` in preview mode (omit `--apply`) to preserve your source. Media extraction, transcription and OCR are optional separate steps; the browser imports already-produced data. Transcription can download model weights on its first run; fetching URLs and using a configured remote LLM summary have separate networking behavior.

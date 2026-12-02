# TraceCue Studio

A local browser workspace for timestamped transcript review, derived from [vsum](https://github.com/mudwing-chen/vsum). Open `vsum/studio_assets/index.html` in your browser and load the synthetic demo. Import a `segments.json` and optional matching local audio/video or term candidates from `corrections.json`. Export an independent `segments.reviewed.json`; only manually approved, uniquely located edits change. The browser UI does not transcribe media itself. No account or upload is required.

![TraceCue Studio showing independent term review choices for two transcript segments](docs/studio-preview.png)

## Quick start

1. Clone this repository or download and extract its ZIP. Open [`vsum/studio_assets/index.html`](vsum/studio_assets/index.html) in a contemporary browser.
2. Choose **载入演示** (Load demo) and **术语审核** (Review terms). Approve the first `FrameFlo → FrameFlow` candidate, but keep the matching text at 00:23. The demo is synthetic.
3. Choose **导出审阅版 JSON** (Export reviewed JSON). Your originals are not overwritten.

For optional CLI transcription, use Python 3.9+ and FFmpeg, then install from this checkout:

```bash
git clone https://github.com/ljim17502-hub/tracecue-studio.git
cd tracecue-studio
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
python -m pip install -e .
tracecue doctor
tracecue transcribe ./lecture.mp4 -o ./review-out
tracecue studio
```

To generate pending term candidates without applying edits, run `tracecue fix review-out/transcript.txt --candidates-json ./corrections.json` and import it with the matching `segments.json` from the same transcription. Choose a new output path; zero matches write an empty candidate list. The command does not write or remove fixed transcripts. Plain `fix` is a dry run and writes nothing.

The `vsum` command remains a compatible alias; the unrelated PyPI package of that name is not this project. The local page does not send media or transcript data. Optional CLI model downloads, URL fetches or a configured remote LLM summarizer have separate network behavior. See the [upstream command reference](UPSTREAM.en.md), [design notes](docs/STUDIO-DESIGN.md) and [MIT license](LICENSE).

# TraceCue Studio · 溯声

[English](README.en.md) · [合成样例](docs/example/)

**本地逐字稿审阅台。** 从时间戳回到原声，按句审核术语，不用一条词表规则覆盖整份转写。

![溯声术语审核台：同一个词在不同片段可以采用不同处理](docs/studio-preview.png)

## 两分钟试用

1. 获取仓库代码，用浏览器打开 [`vsum/studio_assets/index.html`](vsum/studio_assets/index.html) 本地文件。
2. 点击 **载入演示** → **术语审核**。确认第一条 `FrameFlo → FrameFlow`，保留 00:23 原文，将证据不足的项留为待核。
3. 点击 **导出审阅版 JSON**，得到 `segments.reviewed.json`。原始文件不会被覆盖。

演示是合成文本，不含媒体。界面本身不需要安装 Python、模型、字体、后端或联网，不直接执行转写。加载同源音频 / 视频后，点击时间戳可定位，播放器支持的格式视浏览器而定。审阅状态只留在当前页面，刷新前请先导出。

## 用自己的素材

转写 CLI 需要 Python 3.9+、FFmpeg 和 faster-whisper。首次下载模型可能联网；以下示例处理本地媒体。不要安装 PyPI 上的同名包：

```bash
git clone https://github.com/ljim17502-hub/tracecue-studio.git
cd tracecue-studio
python -m venv .venv
source .venv/bin/activate             # Windows：.venv\Scripts\activate
python -m pip install -e .
tracecue doctor
tracecue transcribe ./lecture.mp4 -o ./review-out
tracecue studio
```

- 在 Studio 选择 `review-out/segments.json`；可再加载对应的音视频。
- 用 `tracecue fix review-out/transcript.txt --candidates-json ./corrections.json` 生成待审候选，再与同一次转写的 `segments.json` 一起导入。请选择尚不存在的输出文件；零命中会生成空候选，不会写入或删除 fixed 文件。普通 `fix` 预演不写文件。如果使用 OCR 候选，先按 [上游文档](UPSTREAM.zh.md) 安装 OCR 依赖并执行其离线抽帧流程。
- 导出后可用 `tracecue export --segments ./segments.reviewed.json -o ./reviewed` 再生成文本、Markdown 和字幕。
- `python -m vsum` 与 `vsum` 作为兼容入口保留；老文档中的上游命令仍可使用。

### 为什么不直接全文替换？

原 CLI 的 `fix --apply` 仍保留原有行为。Studio 会把候选对齐到唯一片段开始时间和唯一文本位置，只有手动确认才修改导出的副本。重复出现、无法定位或有歧义的候选应回听核对；同一位置相互冲突的已批准候选会阻止导出。例子：幻灯片上的 **FrameFlow** 不应该改掉后文另一个工具 **FrameFlo**。

## 设计和范围

- 以 [IBM Carbon 的 productive typography](https://www.carbondesignsystem.com/building-blocks/foundations/typography/style-strategies)、[数据表规范](https://carbondesignsystem.com/components/data-table/usage/) 和 [WCAG 2.2 键盘 / 焦点准则](https://www.w3.org/TR/WCAG22/) 为依据，自行实现墨绿 / 薄荷色版，不引入 Carbon 运行库或外部字体。见 [设计规范](docs/STUDIO-DESIGN.md)。
- 适用于本地工作；审阅页不发送素材。上游 CLI 的链接抓取会访问对应网站；若启用远程 LLM 摘要，转写内容会发送到你配置的服务。
- 保留上游转写、引用摘要和导出能力；未新增说话人区分、自动替换、在线上传或账号体系。具体格式和旧命令见 [上游中文说明](UPSTREAM.zh.md)。
- 复用代码来自 [mudwing-chen/vsum](https://github.com/mudwing-chen/vsum/tree/99ee8bccbb9d9c788cab989042714b8b4e8e76b7)，原作者版权与 [MIT 许可](LICENSE) 保留。TraceCue 是独立派生版，不代表上游维护者或 IBM。

## 验证

```bash
python -m pip install -e . --no-deps
for t in tests/test_*.py; do python "$t" || exit 1; done
node --test tests/studio.test.cjs
```

测试使用合成数据，不下载或运行 Whisper / OCR 模型、真实登录或第三方媒体抓取。

如需浏览器复测，另装 Python Playwright 与 Chromium，执行 `python tests/studio-browser-smoke.py`。若使用本机 Chromium 或 Chrome，可用环境变量 `CHROMIUM_PATH` 指定可执行文件；`TRACE_SCREENSHOT` 和 `TRACE_MOBILE_SHOT` 可选写入合成演示截图。

# 上游 vsum 命令行参考

TraceCue Studio 派生自 [mudwing-chen/vsum](https://github.com/mudwing-chen/vsum/tree/99ee8bccbb9d9c788cab989042714b8b4e8e76b7)，保留原作者版权和 [MIT 许可](LICENSE)。此版本仅包含合成示例，不附带真实媒体或逐字稿。

继承的其他命令详见[固定版本的上游说明](https://github.com/mudwing-chen/vsum/blob/99ee8bccbb9d9c788cab989042714b8b4e8e76b7/README.md)。如需本改版，请按 [TraceCue Studio 安装说明](README.md#用自己的素材)自源码安装。安装后 `vsum` 是兼容命令，并不代表应从 PyPI 安装同名项目。

## 从 OCR 生成待审候选

如需 OCR，在本地 TraceCue Studio 源码目录运行 `python -m pip install -e '.[ocr]'`，并确保 FFmpeg 在 PATH 中。针对单份已生成的逐字稿目录：

```bash
tracecue ocr ./review-out
tracecue fix ./review-out --from-ocr ./review-out/ocr.json
tracecue studio
```

在 Studio 打开该目录的 `segments.json`，再导入 `corrections.json`。不要加 `--apply`，以保留原始文件。转写、OCR 均是独立可选步骤；浏览器读入已有产物。首次转写可下载模型，链接抓取和自定义远程 LLM 摘要也可能发出网络请求。

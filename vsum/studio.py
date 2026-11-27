"""TraceCue local browser entry point."""
import argparse
from pathlib import Path
import webbrowser


def studio_cmd(argv):
    parser = argparse.ArgumentParser(prog="tracecue studio", description="打开本地逐字稿审阅台")
    parser.add_argument("--print-path", action="store_true", help="不打开浏览器，只打印入口路径")
    args = parser.parse_args(argv)
    page = Path(__file__).resolve().parent / "studio_assets" / "index.html"
    if not page.is_file():
        raise FileNotFoundError(str(page))
    if args.print_path:
        print(page)
        return 0
    if not webbrowser.open(page.as_uri()):
        print("请用浏览器打开：%s" % page)
    return 0

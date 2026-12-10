"""Build the bundled iOS paper editor and optionally a portable browser preview."""
import argparse
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ui"
NATIVE_STYLE = """
.intro,.statusbar,.app,.island,.home-indicator{display:none!important}
.stage,.device,.screen{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;
  min-width:0!important;min-height:0!important;max-width:none!important;padding:0!important;margin:0!important;
  border:0!important;border-radius:0!important;transform:none!important;box-shadow:none!important}
.screen{--safe-top:0px}
.sheet.large,.sheet{height:100%;max-height:100%;border-radius:0}
"""


def build(portable):
    html = (UI / "index.html").read_text()
    css = (UI / "styles.css").read_text()
    if portable:
        html = html.replace('data-runtime="station"', 'data-runtime="pocket"')
    else:
        css += NATIVE_STYLE
    html = html.replace('<link rel="stylesheet" href="styles.css" />', '<style>' + css + '</style>')

    def inline(match):
        name = match.group(1)
        script = (UI / name).read_text()
        if portable and name == "app.js":
            images = {p.stem: "data:image/png;base64," + base64.b64encode(p.read_bytes()).decode("ascii")
                      for p in sorted((UI / "assets/cats").glob("*.png"))}
            assert len(images) == 20
            ref = "`assets/cats/${c}-${p}.png`"
            assert ref in script
            script = "const CAT_IMAGES=" + json.dumps(images) + ";\n" + script.replace(ref, "CAT_IMAGES[c+'-'+p]")
        script = re.sub(r"</script", lambda m: "<\\/script", script, flags=re.I)
        return "<script>\n" + script + "\n</script>"
    return re.sub(r'<script src="([^"]+)"></script>', inline, html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--portable", type=Path, help="Optional output HTML, including all cat images")
    args = parser.parse_args()
    (ROOT / "Dearbit-iOS/Sources/DearbitKit/PaperEditor.html").write_text(build(False),encoding="utf-8")
    if args.portable:
        args.portable.write_text(build(True),encoding="utf-8")

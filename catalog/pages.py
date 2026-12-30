"""Assemble the public reading site without changing the offline originals."""
from pathlib import Path
from urllib.parse import quote
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "projects/001-wildbound"
GAME = PROJECT / "game"
BLOB = "https://github.com/yydshly/1227_codex_project/blob/main/"


def github(path):
    if not path.is_file():
        raise FileNotFoundError(path)
    return BLOB + quote(path.resolve().relative_to(ROOT).as_posix())


def render(source):
    text = source.read_text("utf8")
    # Online, Markdown opens in GitHub's reader. Source references built by
    # the handbook use the same repository prefix via the injected meta tag.
    def document(match):
        return 'href="' + github(source.parent / match[1]) + '"'

    text = re.sub(r'href="([^"]+\.md)"', document, text)
    if source == GAME / "docs/index.html":
        prefix = BLOB + GAME.relative_to(ROOT).as_posix() + "/"
        text = text.replace("</head>", f'  <meta name="source-base" content="{prefix}" />\n  </head>')
    return text


def build(out):
    # A new directory prevents old files from being published accidentally.
    out.mkdir(parents=True)
    files = {ROOT / "index.html"}
    for name in ("app.js", "style.css", "data.js"):
        files.add(ROOT / "catalog" / name)
    for project in (ROOT / "projects").iterdir():
        if not project.is_dir() or project.name.startswith("_"):
            continue
        if (project / "index.html").is_file():
            files.add(project / "index.html")
        for asset in (project / "assets").glob("*"):
            if asset.suffix.lower() in {".css", ".js", ".jpg", ".webp", ".png"}:
                files.add(asset)
    files.add(GAME / "docs/index.html")
    files.update((GAME / "docs/fieldbook").glob("media/*.jpg"))
    for name in (
        "docs/fieldbook/style.css", "docs/fieldbook/book.js",
        "public/art/mark.svg", "public/fonts/brush.woff2", "public/fonts/cinzel.woff2",
        "release/press/Crossing.mp4", "release/press/opening.jpg",
        "release/press/lion.jpg", "release/press/cross-croc.jpg",
    ):
        files.add(GAME / name)
    for name in ("savanna", "tundra", "ocean", "sky", "ancient"):
        files.add(GAME / f"public/art/{name}.webp")
    for name in ("crossing", "shallows", "stalk", "theme"):
        files.add(GAME / f"public/audio/{name}.mp3")
    for path in sorted(files):
        if path.resolve() != path or not path.is_file():
            raise ValueError(f"Missing file or linked asset: {path}")
        dest = out / path.relative_to(ROOT)
        dest.parent.mkdir(parents=True, exist_ok=True)
        if path.suffix == ".html":
            dest.write_text(render(path), "utf8", newline="\n")
        else:
            shutil.copyfile(path, dest)
    print(f"Pages: {len(files)} files in {out}")


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "_site")

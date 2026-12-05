"""Check a built copy of the site before it is published.

Two checks, both on the rendered files in _site:

1. Nothing published has gone. Every .html page on the live site (the
   gh-pages branch) must still exist in the new build, at the same path.
   A page that is meant to go is listed in tools/retired_urls.txt.

2. No link inside the site is broken. Every local href and src must point
   at a file in the build, and a #fragment must name an id on that page.

Run from the repository root after `quarto render`:

    python tools/check_site.py

Exit status is 0 when both checks pass and 1 when either fails.
"""

from __future__ import annotations

import os
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "_site"
RETIRED = ROOT / "tools" / "retired_urls.txt"
LIVE_REF = "origin/gh-pages"
SKIP_DIRS = ("site_libs/",)


def published_pages() -> list[str]:
    """Paths of the .html pages on the live site."""
    out = subprocess.run(
        ["git", "ls-tree", "-r", "--name-only", LIVE_REF],
        cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout
    return sorted(
        p for p in out.splitlines()
        if p.endswith(".html") and not p.startswith(SKIP_DIRS)
    )


def retired() -> set[str]:
    if not RETIRED.exists():
        return set()
    lines = RETIRED.read_text(encoding="utf-8").splitlines()
    return {ln.strip() for ln in lines if ln.strip() and not ln.startswith("#")}


class Page(HTMLParser):
    """Collects the links out of a page and the ids on it."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[str] = []
        self.ids: set[str] = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "a" and a.get("name"):
            self.ids.add(a["name"])
        for key in ("href", "src"):
            if a.get(key):
                self.links.append(a[key])


def parse(path: Path) -> Page:
    page = Page()
    page.feed(path.read_text(encoding="utf-8", errors="replace"))
    return page


def check_pages_kept() -> list[str]:
    gone_ok = retired()
    problems = []
    for rel in published_pages():
        if rel in gone_ok:
            continue
        if not (SITE / rel).is_file():
            problems.append(f"published page missing from the build: /{rel}")
    return problems


def check_links() -> list[str]:
    problems = []
    cache: dict[Path, Page] = {}
    pages = [p for p in SITE.rglob("*.html") if "site_libs" not in p.parts]
    for src in pages:
        cache.setdefault(src, parse(src))
    for src in pages:
        for link in cache[src].links:
            parts = urlsplit(link)
            if parts.scheme or parts.netloc or link.startswith(("mailto:", "tel:", "javascript:", "data:")):
                continue
            path = unquote(parts.path).replace("\\", "/")
            if "\\" in parts.path:
                # Quarto on Windows writes listing thumbnails with backslashes.
                # The published build is made on Linux, where it does not, so
                # this is only a failure there.
                note = f"{src.relative_to(SITE).as_posix()}: backslash in link {link!r}"
                if os.sep == "/":
                    problems.append(note)
                else:
                    print("  note (Windows build only): " + note)
            if not path:
                target = src
            elif path.startswith("/"):
                target = SITE / path.lstrip("/")
            else:
                target = (src.parent / path).resolve()
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                problems.append(f"{src.relative_to(SITE).as_posix()}: broken link {link!r}")
                continue
            frag = unquote(parts.fragment)
            # Under apps/ a #fragment is read by the app itself (#5d opens a panel
            # of Signal Explorer), so there is no element with that id to find.
            in_app = target.relative_to(SITE).as_posix().startswith("apps/")
            if frag and target.suffix == ".html" and not in_app:
                page = cache.get(target) or cache.setdefault(target, parse(target))
                if frag not in page.ids:
                    problems.append(f"{src.relative_to(SITE).as_posix()}: no #{frag} on {target.relative_to(SITE).as_posix()}")
    return problems


def main() -> int:
    if not SITE.is_dir():
        print("No _site folder: run `quarto render` first.")
        return 1
    kept = check_pages_kept()
    links = check_links()
    n_live = len(published_pages())
    print(f"Pages on the live site: {n_live}. Missing from this build: {len(kept)}.")
    for p in kept:
        print("  " + p)
    print(f"Broken local links in this build: {len(links)}.")
    for p in sorted(set(links)):
        print("  " + p)
    return 1 if (kept or links) else 0


if __name__ == "__main__":
    sys.exit(main())

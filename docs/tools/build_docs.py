"""Screenshots and PDF exports for the final materials (not needed to run the planner).

Needs, in any Python environment:  pip install playwright markdown pypdf segno
and an installed Google Chrome (used headless through Playwright's "chrome" channel).

  python docs/tools/build_docs.py shots [URL]   real dashboard screenshots -> docs/img/
                                                (start the app first: python run.py; default URL
                                                http://127.0.0.1:8000)
  python docs/tools/build_docs.py brief         docs/PROJECT_BRIEF.md -> docs/PROJECT_BRIEF.pdf (A4)
  python docs/tools/build_docs.py slides        docs/slides/index.html -> docs/FARAD_slides.pdf (16:9)
  python docs/tools/build_docs.py qr            docs/slides/assets/qr-repo.svg (repository URL)

Screenshots drive the dashboard through its normal UI in a fresh browser profile, so every
number in them comes from the planner API; only the transient toasts are hidden.
"""
from __future__ import annotations

import html
import re
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1]
IMG = DOCS / "img"
REPO_URL = "https://github.com/FARADTechnologies/ITFEST-Copilot"


def _browser(p):
    return p.chromium.launch(channel="chrome", headless=True)


# --- screenshots ---------------------------------------------------------------------


def shots(base: str) -> None:
    from playwright.sync_api import expect, sync_playwright

    IMG.mkdir(exist_ok=True)

    def pick(page, option: str) -> None:
        page.get_by_role("combobox", name="Scenario").click()
        page.get_by_role("option", name=option, exact=True).click()
        page.wait_for_timeout(1200)  # recalculation + map redraw
        page.evaluate("document.activeElement && document.activeElement.blur()")

    def tab(page, name: str) -> None:
        page.get_by_role("tab", name=re.compile(rf"^{re.escape(name)}")).click()
        page.wait_for_timeout(1200)

    def box(locator, pad: float = 0) -> dict:
        b = locator.bounding_box()
        return {"x": max(0, b["x"] - pad), "y": max(0, b["y"] - pad), "width": b["width"] + 2 * pad, "height": b["height"] + 2 * pad}

    def down_to(locator, pad: float = 14) -> dict:
        """From the top of the page down to the bottom of `locator`, full width."""
        b = locator.bounding_box()
        return {"x": 0, "y": 0, "width": 1440, "height": b["y"] + b["height"] + pad}

    with sync_playwright() as p:
        browser = _browser(p)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2, reduced_motion="reduce")
        page = ctx.new_page()
        page.goto(base)
        page.wait_for_selector("text=Send the truck to")
        page.add_style_tag(content="[data-sonner-toaster]{display:none!important}")

        # One vehicle, judges' run 1, simple view
        pick(page, "J1: 50 kg, 35 min")
        expect(page.get_by_text("Matches the case guide")).to_be_visible()
        page.screenshot(path=IMG / "one-vehicle-j1.png")
        progress = page.locator("section").filter(has=page.get_by_role("heading", name="Run progress"))
        page.screenshot(path=IMG / "brief-one-vehicle.png", clip=down_to(progress))

        # The same with "Why?" open on C (for the slides)
        page.get_by_role("button", name="Why is C not in the plan?").click()
        page.wait_for_timeout(500)
        page.screenshot(path=IMG / "one-vehicle-j1-why.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # Judges' run 4 after its three steps: A collected, 30 min, 25 kg -> trips blocked
        pick(page, "J4: replanning after A is collected")
        for _ in range(3):
            page.get_by_role("button", name="Apply", exact=True).first.click()
            page.wait_for_timeout(1200)
        expect(page.get_by_text("Matches the case guide")).to_be_visible()
        page.screenshot(path=IMG / "one-vehicle-j4-blocked.png")

        # Two vehicles, test shift after the breakdown
        tab(page, "Two vehicles")
        pick(page, "Case guide test shift: after the breakdown")
        expect(page.get_by_text("Matches the case guide").first).to_be_visible()
        page.screenshot(path=IMG / "two-vehicles-breakdown.png")
        hero = page.locator("main section").filter(has_text="Depot map").first
        page.screenshot(path=IMG / "brief-two-vehicles.png", clip=box(hero, 1))

        # Case checks, after every check has run (taller window so all rows fit)
        page.set_viewport_size({"width": 1440, "height": 1180})
        tab(page, "Case checks")
        page.wait_for_function("() => /12 of 12/.test(document.body.innerText)", timeout=30000)
        page.wait_for_timeout(800)
        page.screenshot(path=IMG / "case-checks.png", clip={"x": 0, "y": 0, "width": 1440, "height": 1040})
        page.screenshot(path=IMG / "brief-case-checks.png", clip=down_to(page.locator("tr", has_text="Equal shift"), 1))
        browser.close()
    print("screenshots:", ", ".join(sorted(x.name for x in IMG.glob("*.png"))))


# --- PDFs ----------------------------------------------------------------------------


def _pages(pdf: Path) -> int:
    from pypdf import PdfReader

    return len(PdfReader(str(pdf)).pages)


BRIEF_CSS = """
@font-face { font-family: Inter; font-weight: 100 900; src: url(assets/fonts/inter-latin-wght-normal.woff2) format("woff2"); }
@font-face { font-family: Inter; font-weight: 100 900; src: url(assets/fonts/inter-latin-ext-wght-normal.woff2) format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@page { size: A4; margin: 12mm 15mm 12mm 15mm;
  @bottom-right { content: counter(page) " / " counter(pages); font: 8pt Inter, sans-serif; color: #737373; } }
:root { --ink: #171717; --muted: #525252; --line: #e5e5e5; --soft: #f5f5f5; --run: #059669; --run-strong: #047857; }
* { box-sizing: border-box; }
html { font-family: Inter, system-ui, sans-serif; font-size: 11pt; line-height: 1.34; color: var(--ink);
  font-feature-settings: "tnum" 1, "cv11" 1; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; }
h1 { font-size: 19pt; line-height: 1.15; margin: 0 0 2mm; letter-spacing: -0.01em; }
.meta { margin: 0 0 0.6mm; color: var(--muted); font-size: 9.5pt; }
h2 { font-size: 12.5pt; margin: 3.6mm 0 1.4mm; padding-top: 2mm; border-top: 0.5pt solid var(--line); break-after: avoid; }
h2::before { content: ""; display: inline-block; width: 2.2mm; height: 2.2mm; border-radius: 50%; background: var(--run);
  margin-right: 2mm; vertical-align: 0.4mm; }
p { margin: 0 0 1.6mm; }
ul { margin: 0 0 2mm; padding-left: 5mm; }
li { margin: 0 0 0.8mm; }
strong { font-weight: 650; }
a { color: var(--run-strong); text-decoration: none; }
code { font-family: "Cascadia Mono", Consolas, monospace; font-size: 8.8pt; background: var(--soft); padding: 0 1mm; border-radius: 1mm; }
pre { font-size: 7.9pt; line-height: 1.34; background: var(--soft); border: 0.5pt solid var(--line); border-radius: 2mm;
  padding: 2mm 3mm; margin: 0 0 2.2mm; white-space: pre; overflow: hidden; break-inside: avoid; }
pre code { background: none; padding: 0; font-size: inherit; }
table { width: 100%; border-collapse: collapse; margin: 0 0 2.4mm; font-size: 9.3pt; line-height: 1.3; break-inside: avoid; }
th { text-align: left; font-weight: 600; color: var(--muted); background: var(--soft); }
th, td { padding: 1.1mm 1.8mm; border-bottom: 0.5pt solid var(--line); vertical-align: top; }
td.nw, th.nw { white-space: nowrap; }
figure { margin: 1mm auto 3mm; break-inside: avoid; }
figure img { display: block; width: 100%; border: 0.5pt solid var(--line); border-radius: 1.5mm; }
figcaption { font-size: 8.8pt; color: var(--muted); margin-top: 1mm; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.todo { color: #b45309; font-weight: 600; }
"""


def _figure(m: re.Match) -> str:
    """A Markdown image alone in a paragraph -> figure; a numeric title is its width in %."""
    alt, src, title = m.group(1), m.group(2), m.group(3)
    style = f' style="width:{int(title)}%"' if title and title.isdigit() else ""
    return (f'<figure{style}><img src="{html.escape(src)}" alt="{html.escape(alt)}">'
            f'<figcaption>{html.escape(alt)}</figcaption></figure>')


def brief() -> None:
    import markdown
    from playwright.sync_api import sync_playwright

    md = (DOCS / "PROJECT_BRIEF.md").read_text(encoding="utf-8")
    body = markdown.markdown(md, extensions=["tables", "fenced_code", "sane_lists"])
    # Markdown images on their own line become figures with a caption.
    body = re.sub(r'<p><img alt="([^"]*)" src="([^"]+)"(?: title="([^"]*)")? ?/?></p>', _figure, body)
    body = body.replace("TODO", '<span class="todo">TODO</span>')
    # Short cells ("✓ identical", "7/12") never wrap; long ones flow normally.
    body = re.sub(r"<(td|th)>([^<]{1,14})</(td|th)>", r'<\1 class="nw">\2</\3>', body)
    page_html = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Project brief — Team FARAD</title><style>{BRIEF_CSS}</style></head><body>{body}</body></html>'
    tmp = DOCS / "_brief.html"
    tmp.write_text(page_html, encoding="utf-8")
    out = DOCS / "PROJECT_BRIEF.pdf"
    try:
        with sync_playwright() as p:
            browser = _browser(p)
            page = browser.new_page()
            page.goto(tmp.as_uri())
            page.wait_for_load_state("networkidle")
            page.evaluate("document.fonts.ready")
            page.pdf(path=str(out), prefer_css_page_size=True, print_background=True)
            browser.close()
    finally:
        tmp.unlink(missing_ok=True)
    print(f"{out.relative_to(DOCS.parent)}: {_pages(out)} pages")


def slides() -> None:
    from playwright.sync_api import sync_playwright

    src = DOCS / "slides" / "index.html"
    out = DOCS / "FARAD_slides.pdf"
    with sync_playwright() as p:
        browser = _browser(p)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.goto(src.as_uri())
        page.wait_for_load_state("networkidle")
        page.evaluate("document.fonts.ready")
        page.pdf(path=str(out), width="1920px", height="1080px", print_background=True,
                 margin={"top": "0", "right": "0", "bottom": "0", "left": "0"})
        browser.close()
    print(f"{out.relative_to(DOCS.parent)}: {_pages(out)} pages")


def qr() -> None:
    import segno

    out = DOCS / "slides" / "assets" / "qr-repo.svg"
    out.parent.mkdir(parents=True, exist_ok=True)
    segno.make(REPO_URL, error="m").save(str(out), scale=10, border=2, dark="#171717", light=None, xmldecl=False)
    print(out.relative_to(DOCS.parent))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "shots":
        shots(sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8000")
    elif cmd == "brief":
        brief()
    elif cmd == "slides":
        slides()
    elif cmd == "qr":
        qr()
    else:
        sys.exit(__doc__)

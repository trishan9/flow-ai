from __future__ import annotations

import io

# Server-side PowerPoint (.pptx) generation for the AI Design deck studio. Mirrors
# the on-screen slide layouts. Kept on the backend so the frontend stays Turbopack-
# friendly (no node-only bundler deps).

_THEMES: dict[str, dict[str, str]] = {
    "clean": {"bg": "ffffff", "panel": "f4f7f5", "fg": "0b1410", "muted": "6a7570", "accent": "15803d", "accent2": "0ea5e9"},
    "dark": {"bg": "0e1613", "panel": "18241f", "fg": "f2f6f4", "muted": "9fb0a8", "accent": "34d399", "accent2": "38bdf8"},
    "corporate": {"bg": "ffffff", "panel": "eef2f7", "fg": "0f172a", "muted": "64748b", "accent": "1d4ed8", "accent2": "0ea5e9"},
    "playful": {"bg": "fffaf3", "panel": "fdeef5", "fg": "2a1145", "muted": "6d6a86", "accent": "db2777", "accent2": "7c3aed"},
}


def build_pptx(title: str, slides: list[dict], theme_id: str) -> bytes:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.enum.text import PP_ALIGN
    from pptx.util import Inches, Pt

    th = _THEMES.get(theme_id or "clean", _THEMES["clean"])
    C = lambda k: RGBColor.from_string(th[k])  # noqa: E731

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    def textbox(slide, left, top, width, height):
        tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
        tf = tb.text_frame
        tf.word_wrap = True
        return tf

    def style_run(run, text, size, *, bold=False, color="fg", spacing=None):
        run.text = text
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.color.rgb = C(color)
        if spacing is not None:
            run.font._rPr.set("spc", str(int(spacing)))  # letter spacing (EMU-ish)

    def para(tf, text, size, *, bold=False, color="fg", first=False):
        p = tf.paragraphs[0] if first and not tf.paragraphs[0].runs else tf.add_paragraph()
        style_run(p.add_run(), text, size, bold=bold, color=color)
        return p

    for idx, s in enumerate(slides):
        slide = prs.slides.add_slide(blank)
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = C("bg")

        # left accent bar
        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.12), Inches(7.5))
        bar.fill.solid(); bar.fill.fore_color.rgb = C("accent"); bar.line.fill.background()
        bar.shadow.inherit = False

        layout = str(s.get("layout") or "split")
        t = str(s.get("t") or "")
        sub = str(s.get("sub") or "")
        bullets = [str(b) for b in (s.get("bullets") or [])]
        stats = [x for x in (s.get("stats") or []) if isinstance(x, dict)]
        links = [x for x in (s.get("links") or []) if isinstance(x, dict) and x.get("url")]

        if layout in ("hero", "closing"):
            tf = textbox(slide, 0.9, 1.0, 11.5, 0.5)
            style_run(tf.paragraphs[0].add_run(), "THANK YOU" if layout == "closing" else "FLOWAI · DECK", 14, bold=True, color="accent")
            tf2 = textbox(slide, 0.9, 2.2, 11.6, 2.4)
            style_run(tf2.paragraphs[0].add_run(), t, 46, bold=True, color="fg")
            if sub:
                tf3 = textbox(slide, 0.9, 4.4, 11.2, 1.6)
                style_run(tf3.paragraphs[0].add_run(), sub, 20, color="muted")
        elif layout == "quote":
            tf = textbox(slide, 0.9, 1.2, 0.9, 1.2)
            style_run(tf.paragraphs[0].add_run(), "“", 90, bold=True, color="accent")
            tf2 = textbox(slide, 0.9, 2.3, 11.4, 3.0)
            style_run(tf2.paragraphs[0].add_run(), sub or t, 34, bold=True, color="fg")
            tf3 = textbox(slide, 0.9, 5.4, 11, 0.6)
            style_run(tf3.paragraphs[0].add_run(), f"- {t}", 18, bold=True, color="muted")
        elif layout == "stats" and stats:
            tf = textbox(slide, 0.9, 0.7, 11.5, 1.0)
            style_run(tf.paragraphs[0].add_run(), t, 32, bold=True, color="fg")
            if sub:
                style_run(textbox(slide, 0.9, 1.7, 11.5, 0.7).paragraphs[0].add_run(), sub, 16, color="muted")
            n = max(1, len(stats))
            cw = 11.5 / n
            for j, st in enumerate(stats):
                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.9 + j * cw), Inches(2.9), Inches(cw - 0.25), Inches(2.6))
                card.fill.solid(); card.fill.fore_color.rgb = C("panel"); card.line.fill.background(); card.shadow.inherit = False
                ctf = card.text_frame; ctf.word_wrap = True; ctf.margin_left = Inches(0.25); ctf.margin_top = Inches(0.3)
                style_run(ctf.paragraphs[0].add_run(), str(st.get("value", "")), 40, bold=True, color="accent")
                lp = ctf.add_paragraph(); style_run(lp.add_run(), str(st.get("label", "")), 13, color="muted")
        else:
            # agenda / timeline / comparison / team / split → title + sub + bullets (+ optional image)
            img = s.get("image")
            has_img = isinstance(img, str) and img.startswith("data:")
            cw = 7.1 if has_img else 11.5
            tf = textbox(slide, 0.9, 0.7, cw, 1.0)
            style_run(tf.paragraphs[0].add_run(), t, 32, bold=True, color="fg")
            top = 1.8
            if sub:
                style_run(textbox(slide, 0.9, top, cw, 0.8).paragraphs[0].add_run(), sub, 16, color="muted")
                top += 0.9
            if bullets:
                btf = textbox(slide, 0.9, top, cw, 6.8 - top)
                for k, b in enumerate(bullets):
                    p = btf.paragraphs[0] if k == 0 else btf.add_paragraph()
                    p.space_after = Pt(10)
                    style_run(p.add_run(), f"•  {b}" if layout != "agenda" else f"{k + 1}.  {b}", 17, color="fg")
            if has_img:
                try:
                    import base64
                    b64 = str(img).split(",", 1)[1]
                    slide.shapes.add_picture(io.BytesIO(base64.b64decode(b64)), Inches(8.3), Inches(1.7), width=Inches(4.2))
                except Exception:
                    pass

        # sources / links
        if links:
            ltf = textbox(slide, 0.9, 6.7, 11.5, 0.5)
            for k, l in enumerate(links[:3]):
                p = ltf.paragraphs[0] if k == 0 else ltf.paragraphs[0]
                run = p.add_run()
                style_run(run, f"↗ {l.get('label') or l.get('url')}    ", 11, color="accent2")
                try:
                    run.hyperlink.address = str(l.get("url"))
                except Exception:
                    pass

        # footer + page number
        ftf = textbox(slide, 0.9, 7.02, 6, 0.4)
        style_run(ftf.paragraphs[0].add_run(), title, 10, color="muted")
        ptf = textbox(slide, 11.8, 7.02, 1.3, 0.4)
        pn = ptf.paragraphs[0]; pn.alignment = PP_ALIGN.RIGHT
        style_run(pn.add_run(), f"{idx + 1} / {len(slides)}", 10, color="muted")

        # speaker notes
        note = str(s.get("note") or "")
        if note:
            slide.notes_slide.notes_text_frame.text = note

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()

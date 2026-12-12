"""Builds docs/deck-finale.html from docs/deck-finale.body.html, filling in the measured numbers
(ml/encoder_metrics.json, the end-to-end browser result) and drawing the evidence chart.
Usage: python scripts/build-finale-deck.py <e2e first-guess text, e.g. "11 of 12">
"""
import json
import re
import sys

deck = open("docs/deck.html", encoding="utf8").read()
head = deck[: deck.index("<body>") + len("<body>")].replace("<title>Ankahi · Pitch deck</title>", "<title>Ankahi · Finale deck</title>")
body = open("docs/deck-finale.body.html", encoding="utf8").read()
m = json.load(open("ml/encoder_metrics.json", encoding="utf8"))
res = m["results"]

# Reuse the market funnel and the conversation flow drawn for the Round 2 deck.
funnel = deck[deck.index('<svg viewBox="0 0 600 292"'):]
funnel = funnel[: funnel.index("</svg>") + 6]
# The funnel's own arithmetic (30,000-95,000 beds x 75% x 365/6 x 24% x 54%) gives 1.8-5.6 lakh.
funnel = funnel.replace('font-size="20" fill="#FFFFFF">≈2–5 lakh<', 'font-size="16" fill="#FFFFFF">≈1.8–5.6 lakh<')
assert "1.8–5.6 lakh" in funnel
flow = deck[deck.index('<svg viewBox="0 0 1210 130"'):]
flow = flow[: flow.index("</svg>") + 6]
flow = flow.replace("in the nurse's language;", "nurse's language, own voice;")
flow = flow.replace("out loud, Hindi / Tamil /", "out loud, in any of").replace('English: "Dard kahan hai?"', '11 languages: "Dard kahan hai?"')


def pct(x):
    return round(100 * x)


ph = res["miracl_unseen_speakers_unseen_phrases"]
wd = res["miracl_unseen_speakers_unseen_words"]
groups = [
    ("Phrases", "first guess", "top1", ph),
    ("Phrases", "top three", "top3", ph),
    ("Words", "first guess", "top1", wd),
    ("Words", "top three", "top3", wd),
]
SERIES = (("fused", "#2F5D46", "Ankahi (fused)"), ("encoder", "#7FA58C", "encoder only"), ("dtw", "#C9D9CC", "template matching only"))
H, y0, bw = 185, 228, 34
parts = ['<svg viewBox="0 0 560 300" style="width:100%;height:100%" font-family="Georgia">',
         f'<line x1="14" y1="{y0}" x2="552" y2="{y0}" stroke="#E2DBCF" stroke-width="2"/>']
for i, (kind, label, metric, d) in enumerate(groups):
    gx = 22 + i * 134
    for j, (method, color, _) in enumerate(SERIES):
        v = d[f"personal_3shot_{method}"][metric]
        h = H * v
        x = gx + j * (bw + 4)
        parts.append(f'<rect x="{x}" y="{y0 - h:.1f}" width="{bw}" height="{h:.1f}" rx="4" fill="{color}"/>')
        parts.append(f'<text x="{x + bw / 2}" y="{y0 - h - 6:.1f}" text-anchor="middle" font-family="Consolas" font-size="12.5" fill="#1E293B">{pct(v)}%</text>')
    mid = gx + 1.5 * bw + 4
    parts.append(f'<text x="{mid}" y="{y0 + 19}" text-anchor="middle" font-size="13" fill="#1E293B">{kind}</text>')
    parts.append(f'<text x="{mid}" y="{y0 + 36}" text-anchor="middle" font-size="12" fill="#64748B">{label}</text>')
for j, (_, color, name) in enumerate(SERIES):
    parts.append(f'<rect x="{18 + j * 178}" y="4" width="13" height="13" fill="{color}"/><text x="{36 + j * 178}" y="15" font-size="12.5" fill="#1E293B">{name}</text>')
parts.append("</svg>")
chart = "".join(parts)

info = m["info"]
speakers = len(info["trained_on"]["grid_speakers"]) + info["trained_on"]["crema_actors"]
e2e = sys.argv[1] if len(sys.argv) > 1 else "most"
html = head + body
html = html.replace("{{FUNNEL}}", funnel).replace("{{FLOW}}", flow).replace("{{CHART}}", chart)
html = html.replace("{{TRAIN_SPEAKERS}}", str(speakers)).replace("{{E2E}}", e2e)
left = re.findall(r"\{\{\w+\}\}", html)
assert not left, left
open("docs/deck-finale.html", "w", encoding="utf8", newline="\n").write(html)
print("deck written;", speakers, "training speakers;", [(g[0], g[1], [pct(g[3][f"personal_3shot_{m}"][g[2]]) for m, _, _ in SERIES]) for g in groups])

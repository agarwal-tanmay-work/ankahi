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
flow = deck[deck.index('<svg viewBox="0 0 1210 130"'):]
flow = flow[: flow.index("</svg>") + 6]
flow = flow.replace("in the nurse's language;", "nurse's language, own voice;")


def pct(x):
    return round(100 * x)


ph = res["miracl_unseen_speakers_unseen_phrases"]
wd = res["miracl_unseen_speakers_unseen_words"]
groups = [
    ("Phrases", "first guess", ph["personal_3shot_encoder"]["top1"], ph["personal_3shot_dtw"]["top1"]),
    ("Phrases", "top three", ph["personal_3shot_encoder"]["top3"], ph["personal_3shot_dtw"]["top3"]),
    ("Words", "first guess", wd["personal_3shot_encoder"]["top1"], wd["personal_3shot_dtw"]["top1"]),
    ("Words", "top three", wd["personal_3shot_encoder"]["top3"], wd["personal_3shot_dtw"]["top3"]),
]
H, y0, bw = 190, 225, 46
parts = ['<svg viewBox="0 0 560 300" style="width:100%;height:100%" font-family="Georgia">',
         f'<line x1="20" y1="{y0}" x2="550" y2="{y0}" stroke="#E2DBCF" stroke-width="2"/>']
for i, (kind, label, enc, dtw) in enumerate(groups):
    gx = 30 + i * 130
    for j, (v, color) in enumerate(((enc, "#3F7058"), (dtw, "#A9C1AE"))):
        h = H * v
        x = gx + j * (bw + 6)
        parts.append(f'<rect x="{x}" y="{y0 - h:.1f}" width="{bw}" height="{h:.1f}" rx="4" fill="{color}"/>')
        parts.append(f'<text x="{x + bw / 2}" y="{y0 - h - 7:.1f}" text-anchor="middle" font-family="Consolas" font-size="15" fill="#1E293B">{pct(v)}%</text>')
    parts.append(f'<text x="{gx + bw + 3}" y="{y0 + 20}" text-anchor="middle" font-size="13" fill="#1E293B">{kind}</text>')
    parts.append(f'<text x="{gx + bw + 3}" y="{y0 + 37}" text-anchor="middle" font-size="12" fill="#64748B">{label}</text>')
parts.append('<rect x="330" y="10" width="14" height="14" fill="#3F7058"/><text x="350" y="22" font-size="13" fill="#1E293B">Ankahi lip encoder</text>')
parts.append('<rect x="330" y="32" width="14" height="14" fill="#A9C1AE"/><text x="350" y="44" font-size="13" fill="#1E293B">previous method (DTW)</text>')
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
print("deck written;", speakers, "training speakers;", [(g[0], g[1], pct(g[2]), pct(g[3])) for g in groups])

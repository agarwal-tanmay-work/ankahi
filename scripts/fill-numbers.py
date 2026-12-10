"""Replaces {{dataset.condition.metric}} tokens in a text file with measured percentages from
ml/encoder_metrics.json (e.g. {{miracl_unseen_speakers_unseen_phrases.personal_3shot_encoder.top1}} -> 91%),
and {{extra:NAME}} with values passed as NAME=value arguments.
Usage: python scripts/fill-numbers.py <file> [NAME=value ...]
"""
import json
import re
import sys

path = sys.argv[1]
extras = dict(a.split("=", 1) for a in sys.argv[2:])
m = json.load(open("ml/encoder_metrics.json", encoding="utf8"))
text = open(path, encoding="utf8").read()


def value(token: str) -> str:
    if token.startswith("extra:"):
        return extras[token[6:]]
    if token.startswith("info."):
        node = m["info"]
        for k in token.split(".")[1:]:
            node = node[k]
        return str(node)
    node = m["results"]
    for k in token.split("."):
        node = node[k]
    return f"{round(100 * node)}%" if isinstance(node, float) else str(node)


text = re.sub(r"\{\{([\w:.\-]+)\}\}", lambda mt: value(mt.group(1)), text)
open(path, "w", encoding="utf8", newline="\n").write(text)
left = re.findall(r"\{\{[\w:.\-]+\}\}", text)
print("filled", path, "remaining tokens:", left)

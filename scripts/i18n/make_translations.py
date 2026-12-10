"""Translates Ankahi's patient-facing texts into Indian languages with Sarvam (mayura:v1) and back-translates
each result to English for review. Classic-colloquial first; if Latin letters remain, formal.
Usage: python -I make_translations.py <repo dir> <out.json>"""
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.stdout.reconfigure(encoding="utf-8")
repo, out_path = sys.argv[1], sys.argv[2]
env = open(os.path.join(repo, ".env"), encoding="utf8").read().splitlines()
KEY = next(l.split("=", 1)[1].strip().strip('"') for l in env if l.startswith("SARVAM_API_KEY="))


def tr(text, src, tgt, mode):
    body = {"input": text, "source_language_code": src, "target_language_code": tgt, "model": "mayura:v1", "mode": mode}
    for k in range(6):
        try:
            req = urllib.request.Request("https://api.sarvam.ai/translate", data=json.dumps(body).encode(), method="POST",
                                         headers={"api-subscription-key": KEY, "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read())["translated_text"].strip()
        except Exception as err:  # rate limits, timeouts: back off and retry
            time.sleep(2 * (k + 1))
            last = err
    raise RuntimeError(f"translate failed: {last}")


items = {}
for p in json.load(open(os.path.join(repo, "public", "phrases.json"), encoding="utf8")):
    items[f"p:{p['id']}"] = p["en"]
items.update({
    "l:elseOpt": "Something else", "l:needs": "Needs", "l:body": "Where it hurts", "l:people": "People",
    "l:feelings": "Feelings", "l:answers": "Answers", "l:urgent": "Urgent",
    "r:coming": "Help is coming now.", "r:two_min": "Someone will come in two minutes.",
    "r:doctor": "The doctor is being called.", "r:got_it": "Your message has been received.",
    "r:again": "Please say it again.",
    "a:name": "Hello, my name is ___.",
    "a:read": "I live with my family. In the morning I like a cup of tea and the newspaper. In the evening we all sit together and talk about our day.",
})
LANGS = ["ml", "te", "kn", "bn", "mr", "gu", "pa", "od", "hi", "ta"]


def job(lang_key):
    lang, key = lang_key
    en = items[key]
    code = f"{lang}-IN"
    t = tr(en, "en-IN", code, "classic-colloquial")
    mode = "classic-colloquial"
    if re.search(r"[A-Za-z]", t.replace("___", "")):
        t, mode = tr(en, "en-IN", code, "formal"), "formal"
    back = tr(t, code, "en-IN", "formal")
    return lang, key, {"text": t, "mode": mode, "back": back, "en": en}


out = {l: {} for l in LANGS}
jobs = [(l, k) for l in LANGS for k in items]
with ThreadPoolExecutor(4) as pool:
    for i, (lang, key, v) in enumerate(pool.map(job, jobs)):
        out[lang][key] = v
        if i % 50 == 0:
            print(f"{i}/{len(jobs)}", flush=True)
json.dump(out, open(out_path, "w", encoding="utf8"), ensure_ascii=False, indent=1)
print("saved", out_path, len(jobs), "items")

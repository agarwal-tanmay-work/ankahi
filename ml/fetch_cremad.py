"""Download a subset of CREMA-D videos (ODbL 1.0 + DbCL 1.0, Cao et al. 2014) from GitHub LFS.

Training actors 1001-1070: 12 sentences x {NEU, HAP, SAD} (36 clips each).
Held-out test actors 1071-1091: 12 sentences x all 6 emotions (72 clips each).

Usage: python ml/fetch_cremad.py <out dir>
"""
from __future__ import annotations

import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

SENTENCES = ["IEO", "TIE", "IOM", "IWW", "TAI", "MTI", "IWL", "ITH", "DFA", "ITS", "TSI", "WSI"]
URL = "https://media.githubusercontent.com/media/CheyneyComputerScience/CREMA-D/master/VideoFlash/{}"


def wanted() -> list[str]:
    names = []
    for actor in range(1001, 1092):
        emotions = ["NEU", "HAP", "SAD"] if actor <= 1070 else ["ANG", "DIS", "FEA", "HAP", "NEU", "SAD"]
        for s in SENTENCES:
            for e in emotions:
                level = "XX" if not (s == "IEO" and e != "NEU") else "MD"
                names.append(f"{actor}_{s}_{e}_{level}.flv")
    return names


def fetch(out: str, name: str) -> str:
    dest = os.path.join(out, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 1000:
        return "skip"
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL.format(name), headers={"User-Agent": "ankahi-research"}), timeout=120) as r:
                data = r.read()
            if len(data) > 1000:
                with open(dest, "wb") as f:
                    f.write(data)
                return "ok"
            return "missing"
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return "missing"
        except Exception:
            pass
        time.sleep(2 * (k + 1))
    return "failed"


def main() -> None:
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    names = wanted()
    t0 = time.time()
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda n: fetch(out, n), names))
    from collections import Counter
    print(Counter(results), f"{time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()

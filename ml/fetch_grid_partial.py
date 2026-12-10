"""Download part of a GRID speaker zip from Zenodo, using HTTP range requests.

Reads the zip's central directory remotely, then fetches the chosen entries and writes them as a
small local zip (sN.zip) that zipfile can open.

Default: the first N entries (one contiguous range, fast). The archives are alphabetical, so these
are all "bin ..." sentences in blue or green.
--mix: N entries spread evenly over the "lay", "place" and "set" sentences (all colours,
prepositions, letters and digits), fetched one by one. Use it to complete the vocabulary.

Usage: python ml/fetch_grid_partial.py [--mix] <out dir> <videos per speaker> s1 s2 ...
"""
from __future__ import annotations

import os
import struct
import sys
import time
from concurrent.futures import ThreadPoolExecutor
import urllib.request
import zipfile
import zlib

URL = "https://zenodo.org/api/records/3625687/files/{}.zip/content"
CHUNK = 16 * 1024 * 1024


def get_range(url: str, start: int, end: int, tries: int = 6, timeout: int = 300) -> bytes:
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}", "User-Agent": "ankahi-research"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
            if len(data) == end - start + 1:
                return data
        except Exception as err:  # gateway timeouts happen; back off and retry
            print("  retry", k + 1, type(err).__name__, flush=True)
        time.sleep(3 * (k + 1))
    raise RuntimeError(f"range {start}-{end} failed")


def get_big(url: str, start: int, end: int, workers: int = 8) -> bytes:
    """Fetch a large range as parallel 16 MB chunks."""
    spans = [(a, min(a + CHUNK - 1, end)) for a in range(start, end + 1, CHUNK)]
    with ThreadPoolExecutor(workers) as pool:
        parts = list(pool.map(lambda sp: get_range(url, *sp), spans))
    return b"".join(parts)


def total_size(url: str, tries: int = 8) -> int:
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Range": "bytes=0-0", "User-Agent": "ankahi-research"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return int(r.headers["Content-Range"].split("/")[1])
        except Exception as err:
            print("  size retry", k + 1, type(err).__name__, flush=True)
            time.sleep(5 * (k + 1))
    raise RuntimeError("size request failed")


def central_directory(url: str, size: int):
    tail = get_range(url, max(0, size - 70000), size - 1)
    i = tail.rfind(b"PK\x05\x06")
    cd_size, cd_off = struct.unpack("<II", tail[i + 12:i + 20])
    if cd_off == 0xFFFFFFFF:  # ZIP64
        j = tail.rfind(b"PK\x06\x06")
        cd_size, cd_off = struct.unpack("<QQ", tail[j + 40:j + 56])
    cd = get_range(url, cd_off, cd_off + cd_size - 1)
    entries, p = [], 0
    while p < len(cd) and cd[p:p + 4] == b"PK\x01\x02":
        method, = struct.unpack("<H", cd[p + 10:p + 12])
        csize, usize = struct.unpack("<II", cd[p + 20:p + 28])
        nlen, xlen, clen = struct.unpack("<HHH", cd[p + 28:p + 34])
        off, = struct.unpack("<I", cd[p + 42:p + 46])
        name = cd[p + 46:p + 46 + nlen].decode("utf8", "replace")
        entries.append((name, off, csize, usize, method))
        p += 46 + nlen + xlen + clen
    return entries


def main() -> None:
    args = sys.argv[1:]
    mix = "--mix" in args
    args = [a for a in args if a != "--mix"]
    out_dir, per = args[0], int(args[1])
    os.makedirs(out_dir, exist_ok=True)
    for spk in args[2:]:
        try:
            (fetch_mix if mix else fetch_speaker)(out_dir, per, spk)
        except Exception as err:  # skip this speaker, keep going
            print(spk, "FAILED", type(err).__name__, err, flush=True)


def real_videos(url: str, size: int):
    # Skip macOS resource-fork stubs (__MACOSX/._name.mpg): they are not videos.
    return [e for e in central_directory(url, size) if e[0].lower().endswith(".mpg") and "__MACOSX" not in e[0] and not os.path.basename(e[0]).startswith("._")]


def fetch_mix(out_dir: str, per: int, spk: str) -> None:
    dest = os.path.join(out_dir, f"{spk}.zip")
    if os.path.exists(dest):
        print(spk, "already here", flush=True)
        return
    url = URL.format(spk)
    size = total_size(url)
    pool_ = sorted((e for e in real_videos(url, size) if os.path.basename(e[0])[0] in "lps"), key=lambda e: os.path.basename(e[0]))
    step = len(pool_) / per
    entries = [pool_[int(i * step)] for i in range(min(per, len(pool_)))]

    done = [0]

    def one(e):
        name, off, csize, usize, method = e
        # Small requests: a stalled connection is retried after 60 s instead of 5 minutes.
        blob = get_range(url, off, min(size - 1, off + 30 + len(name.encode()) + 1024 + csize), tries=8, timeout=60)
        done[0] += 1
        if done[0] % 25 == 0:
            print(f"  {spk}: {done[0]}/{len(entries)}", flush=True)
        assert blob[:4] == b"PK\x03\x04", (spk, name)
        nlen, xlen = struct.unpack("<HH", blob[26:30])
        data = blob[30 + nlen + xlen:30 + nlen + xlen + csize]
        return name, (data if method == 0 else zlib.decompress(data, -15))

    t0 = time.time()
    with ThreadPoolExecutor(6) as pool:
        items = list(pool.map(one, entries))
    tmp = dest + ".part"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as zf:
        for name, raw in items:
            zf.writestr(name, raw)
    os.replace(tmp, dest)
    mb = sum(len(r) for _, r in items) / 1e6
    print(f"{spk}: {len(items)} mixed videos, {mb:.0f} MB in {time.time() - t0:.0f}s", flush=True)


def fetch_speaker(out_dir: str, per: int, spk: str) -> None:
    if True:
        dest = os.path.join(out_dir, f"{spk}.zip")
        if os.path.exists(dest):
            print(spk, "already here", flush=True)
            return
        url = URL.format(spk)
        size = total_size(url)
        real = real_videos(url, size)
        entries = sorted(real, key=lambda e: e[1])[:per]
        start, last = entries[0][1], entries[-1]
        end = last[1] + 30 + len(last[0].encode()) + 512 + last[2]
        t0 = time.time()
        block = get_big(url, start, min(end, size - 1))
        tmp = dest + ".part"
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as zf:
            for name, off, csize, usize, method in entries:
                p = off - start
                assert block[p:p + 4] == b"PK\x03\x04", (spk, name)
                nlen, xlen = struct.unpack("<HH", block[p + 26:p + 30])
                data = block[p + 30 + nlen + xlen:p + 30 + nlen + xlen + csize]
                raw = data if method == 0 else zlib.decompress(data, -15)
                zf.writestr(name, raw)
        os.replace(tmp, dest)
        print(f"{spk}: {len(entries)} videos, {len(block) / 1e6:.0f} MB in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()

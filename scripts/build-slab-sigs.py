#!/usr/bin/env python3
"""
Builds slab-sigs.js with perceptual CIELAB + Sobel veining signatures for EVERY photo
listed in catalogue-data.js (all 162 albums / 1,326+ photos), matching app.js extractRegionSig().

Usage:
  python scripts/build-slab-sigs.py
"""
import json
import math
import os
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CAT_PATH = ROOT / "catalogue-data.js"
OUT_PATH = ROOT / "slab-sigs.js"

# Precompute sRGB -> linear LUT for speed
SRGB_LUT = [
    ((v / 255.0 + 0.055) / 1.055) ** 2.4 if (v / 255.0) > 0.04045 else (v / 255.0) / 12.92
    for v in range(256)
]


def rgb_to_lab(r: int, g: int, b: int):
    R = SRGB_LUT[r]
    G = SRGB_LUT[g]
    B = SRGB_LUT[b]
    X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
    Y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / 1.00000
    Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
    fx = X ** (1.0 / 3.0) if X > 0.008856 else (7.787 * X) + (16.0 / 116.0)
    fy = Y ** (1.0 / 3.0) if Y > 0.008856 else (7.787 * Y) + (16.0 / 116.0)
    fz = Z ** (1.0 / 3.0) if Z > 0.008856 else (7.787 * Z) + (16.0 / 116.0)
    return (116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz))


def bin_ab(v: float) -> int:
    if v < -12.0:
        return 0
    if v < -4.0:
        return 1
    if v < 3.5:
        return 2
    if v < 10.0:
        return 3
    return 4


def extract_region_sig(img_path: Path, rx0=0.14, ry0=0.22, rx1=0.86, ry1=0.74, mask_dark_rack=True):
    N = 64
    with Image.open(img_path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        W, H = im.size
        sx = int(math.floor(W * rx0))
        sy = int(math.floor(H * ry0))
        sw = max(1, int(math.floor(W * (rx1 - rx0))))
        sh = max(1, int(math.floor(H * (ry1 - ry0))))
        crop = im.crop((sx, sy, sx + sw, sy + sh)).resize((N, N), Image.Resampling.BILINEAR)
        pixels = list(crop.getdata())

    total = N * N
    gray = [0.0] * total
    Larr = [0.0] * total
    Aarr = [0.0] * total
    Barr = [0.0] * total
    bright_count = 0

    for i, (r, g, b) in enumerate(pixels):
        L, a, bb = rgb_to_lab(r, g, b)
        Larr[i] = L
        Aarr[i] = a
        Barr[i] = bb
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b
        if L > 55.0:
            bright_count += 1

    do_mask = bool(mask_dark_rack and (bright_count / total > 0.35))
    hist = [0.0] * 125
    l_vals = []
    sumL = sumA = sumB = sumC = 0.0
    neutral_cnt = pink_cnt = warm_cnt = green_cnt = dark_cnt = bright_white_cnt = used = 0

    for i in range(total):
        L = Larr[i]
        a = Aarr[i]
        bb = Barr[i]
        if do_mask and L < 20.0:
            continue
        used += 1
        C = math.hypot(a, bb)
        sumL += L
        sumA += a
        sumB += bb
        sumC += C
        l_vals.append(L)

        lb = min(4, max(0, int(math.floor(L / 20.0))))
        ab = bin_ab(a)
        bb_bin = bin_ab(bb)
        hist[lb * 25 + ab * 5 + bb_bin] += 1.0

        if C < 6.0:
            neutral_cnt += 1
        if a > 5.0:
            pink_cnt += 1
        if bb > 8.0:
            warm_cnt += 1
        if a < -5.0:
            green_cnt += 1
        if L < 35.0:
            dark_cnt += 1
        if L > 76.0 and C < 7.5:
            bright_white_cnt += 1

    if used == 0:
        used = 1

    sparse_h = []
    for k in range(125):
        val = hist[k] / used
        if val >= 0.002:
            sparse_h.append([k, round(val, 3)])

    l_vals.sort()
    meanL = sumL / used
    meanA = sumA / used
    meanB = sumB / used
    meanC = sumC / used
    p12 = l_vals[int(len(l_vals) * 0.12)] if l_vals else 0.0
    p88 = l_vals[int(len(l_vals) * 0.88)] if l_vals else 0.0
    lSpread = p88 - p12

    edge_sum = 0.0
    strong_edges = 0
    gx_sum = 0.0
    gy_sum = 0.0
    e_count = 0
    quad_edge = [0.0, 0.0, 0.0, 0.0]
    quad_cnt = [0, 0, 0, 0]
    half = N >> 1

    for y in range(1, N - 1):
        row_prev = (y - 1) * N
        row_cur = y * N
        row_next = (y + 1) * N
        qy = 0 if y < half else 2
        for x in range(1, N - 1):
            gx = (
                -gray[row_prev + x - 1] - 2.0 * gray[row_cur + x - 1] - gray[row_next + x - 1]
                + gray[row_prev + x + 1] + 2.0 * gray[row_cur + x + 1] + gray[row_next + x + 1]
            )
            gy = (
                -gray[row_prev + x - 1] - 2.0 * gray[row_prev + x] - gray[row_prev + x + 1]
                + gray[row_next + x - 1] + 2.0 * gray[row_next + x] + gray[row_next + x + 1]
            )
            mag = math.hypot(gx, gy) / 1020.0
            edge_sum += mag
            if mag > 0.12:
                strong_edges += 1
            gx_sum += abs(gx)
            gy_sum += abs(gy)
            q = qy + (0 if x < half else 1)
            quad_edge[q] += mag
            quad_cnt[q] += 1
            e_count += 1

    q_means = [quad_edge[i] / max(1, quad_cnt[i]) for i in range(4)]
    edge_uniformity = min(q_means) / (max(q_means) + 1e-5)

    return {
        "meanL": round(meanL, 2),
        "meanA": round(meanA, 2),
        "meanB": round(meanB, 2),
        "meanC": round(meanC, 2),
        "lSpread": round(lSpread, 2),
        "neutralRatio": round(neutral_cnt / used, 3),
        "pinkRatio": round(pink_cnt / used, 3),
        "warmRatio": round(warm_cnt / used, 3),
        "greenRatio": round(green_cnt / used, 3),
        "darkRatio": round(dark_cnt / used, 3),
        "brightWhiteRatio": round(bright_white_cnt / used, 3),
        "edgeMean": round(edge_sum / e_count, 4),
        "strongRatio": round(strong_edges / e_count, 4),
        "horizRatio": round(gy_sum / (gx_sum + gy_sum + 1e-5), 3),
        "edgeUniformity": round(edge_uniformity, 3),
        "maskedRatio": round((total - used) / total, 3),
        "h": sparse_h,
    }


def main():
    raw = CAT_PATH.read_text(encoding="utf-8").strip()
    if raw.startswith("window.CATALOGUE_SLABS="):
        raw = raw[len("window.CATALOGUE_SLABS="):]
    raw = raw.rstrip(";")
    slabs = json.loads(raw)

    sigs = {}
    missing = []
    for s in slabs:
        imgs = s.get("imgs") or ([s["img"]] if s.get("img") else [])
        for rel in imgs:
            norm = str(rel).lstrip("/")
            if norm in sigs:
                continue
            full = ROOT / norm.replace("/", os.sep)
            if not full.exists():
                missing.append(norm)
                continue
            sigs[norm] = extract_region_sig(full)

    payload = "window.SLAB_VISUAL_SIGS=" + json.dumps(sigs, separators=(",", ":"), ensure_ascii=False) + ";\n"
    OUT_PATH.write_text(payload, encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024.0
    print(f"Generated {len(sigs)} visual signatures across {len(slabs)} albums -> {OUT_PATH.name} ({size_kb:.1f} KB)")
    if missing:
        print(f"WARNING: {len(missing)} missing images: {missing[:10]}")


if __name__ == "__main__":
    main()

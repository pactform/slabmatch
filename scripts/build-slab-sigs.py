#!/usr/bin/env python3
"""
Builds slab-sigs.js (v2, 128x128) with perceptual CIELAB base-vs-vein color,
4-bin Sobel veining orientation & anisotropy, multi-scale texture, and 125-bin
color histograms for EVERY photo in catalogue-data.js, matching src/js/matcher.js.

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


def sobel_stats(gray, N: int):
    edge_sum = 0.0
    strong_edges = 0
    gx_sum = 0.0
    gy_sum = 0.0
    ori = [0.0, 0.0, 0.0, 0.0]
    quad_edge = [0.0, 0.0, 0.0, 0.0]
    quad_cnt = [0, 0, 0, 0]
    half = N >> 1
    e_count = 0
    pi4 = math.pi / 4.0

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
            if mag > 0.10:
                strong_edges += 1
                ang = math.atan2(gy, gx)
                if ang < 0.0:
                    ang += math.pi
                b = int((ang + pi4 / 2.0) / pi4) % 4
                ori[b] += mag
            gx_sum += abs(gx)
            gy_sum += abs(gy)
            q = qy + (0 if x < half else 1)
            quad_edge[q] += mag
            quad_cnt[q] += 1
            e_count += 1

    edge_mean = edge_sum / max(1, e_count)
    strong_ratio = strong_edges / max(1, e_count)
    horiz_ratio = gy_sum / (gx_sum + gy_sum + 1e-5)
    ori_tot = sum(ori) + 1e-6
    ori_norm = [round(v / ori_tot, 3) for v in ori]
    aniso = round((max(ori_norm) - min(ori_norm)) / (max(ori_norm) + 1e-5), 3) if ori_tot > 0.05 else 0.0
    q_means = [quad_edge[i] / max(1, quad_cnt[i]) for i in range(4)]
    edge_uniformity = min(q_means) / (max(q_means) + 1e-5)
    return edge_mean, strong_ratio, horiz_ratio, ori_norm, aniso, edge_uniformity


def extract_region_sig(img_path: Path, rx0=0.14, ry0=0.20, rx1=0.86, ry1=0.76, mask_dark_rack=True):
    N = 128
    with Image.open(img_path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        W, H = im.size
        sx = int(math.floor(W * rx0))
        sy = int(math.floor(H * ry0))
        sw = max(1, int(math.floor(W * (rx1 - rx0))))
        sh = max(1, int(math.floor(H * (ry1 - ry0))))
        crop = im.crop((sx, sy, sx + sw, sy + sh))
        im128 = crop.resize((N, N), Image.Resampling.BILINEAR)
        im32 = crop.resize((32, 32), Image.Resampling.BILINEAR)
        px128 = list(im128.getdata())
        px32 = list(im32.getdata())

    gray128 = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in px128]
    gray32 = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in px32]
    edge128, strong128, horiz_ratio, ori4, aniso, edge_uniformity = sobel_stats(gray128, N)
    edge32, _, _, _, _, _ = sobel_stats(gray32, 32)
    fine_ratio = round(edge128 / (edge32 + 0.008), 3)

    # Sample 64x64 grid (every 2nd pixel) for perceptual Lab stats + base/vein split
    labs = []
    bright_count = 0
    for y in range(0, N, 2):
        row = y * N
        for x in range(0, N, 2):
            r, g, b = px128[row + x]
            L, a, bb = rgb_to_lab(r, g, b)
            labs.append((L, a, bb))
            if L > 55.0:
                bright_count += 1

    total = len(labs)
    do_mask = bool(mask_dark_rack and (bright_count / total > 0.35))
    valid = [t for t in labs if not (do_mask and t[0] < 20.0)]
    if not valid:
        valid = labs
    used = len(valid)

    hist = [0.0] * 125
    sumL = sumA = sumB = sumC = 0.0
    neutral_cnt = pink_cnt = warm_cnt = green_cnt = dark_cnt = bright_white_cnt = 0

    for L, a, bb in valid:
        C = math.hypot(a, bb)
        sumL += L
        sumA += a
        sumB += bb
        sumC += C
        lb = min(4, max(0, int(math.floor(L / 20.0))))
        hist[lb * 25 + bin_ab(a) * 5 + bin_ab(bb)] += 1.0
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

    valid.sort(key=lambda t: t[0])
    medL = valid[used // 2][0]
    if medL >= 48.0:
        base_slice = valid[int(used * 0.35):]
        vein_slice = valid[:max(1, int(used * 0.20))]
    else:
        base_slice = valid[:max(1, int(used * 0.65))]
        vein_slice = valid[int(used * 0.80):]

    def avg3(sl):
        n = max(1, len(sl))
        return (
            round(sum(x[0] for x in sl) / n, 2),
            round(sum(x[1] for x in sl) / n, 2),
            round(sum(x[2] for x in sl) / n, 2),
        )

    baseL, baseA, baseB = avg3(base_slice)
    veinL, veinA, veinB = avg3(vein_slice)
    p12 = valid[int(used * 0.12)][0]
    p88 = valid[int(used * 0.88)][0]
    lSpread = p88 - p12
    sparse_h = [[k, round(hist[k] / used, 3)] for k in range(125) if hist[k] / used >= 0.002]

    return {
        "meanL": round(sumL / used, 2),
        "meanA": round(sumA / used, 2),
        "meanB": round(sumB / used, 2),
        "meanC": round(sumC / used, 2),
        "baseL": baseL,
        "baseA": baseA,
        "baseB": baseB,
        "veinL": veinL,
        "veinA": veinA,
        "veinB": veinB,
        "lSpread": round(lSpread, 2),
        "neutralRatio": round(neutral_cnt / used, 3),
        "pinkRatio": round(pink_cnt / used, 3),
        "warmRatio": round(warm_cnt / used, 3),
        "greenRatio": round(green_cnt / used, 3),
        "darkRatio": round(dark_cnt / used, 3),
        "brightWhiteRatio": round(bright_white_cnt / used, 3),
        "edgeMean": round(edge128, 4),
        "edgeCoarse": round(edge32, 4),
        "fineRatio": fine_ratio,
        "strongRatio": round(strong128, 4),
        "horizRatio": round(horiz_ratio, 3),
        "ori4": ori4,
        "aniso": aniso,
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
    for s in slabs:
        imgs = s.get("imgs") or ([s["img"]] if s.get("img") else [])
        for rel in imgs:
            norm = str(rel).lstrip("/")
            if norm in sigs:
                continue
            full = ROOT / norm.replace("/", os.sep)
            if not full.exists():
                continue
            sigs[norm] = extract_region_sig(full)

    payload = "window.SLAB_VISUAL_SIGS=" + json.dumps(sigs, separators=(",", ":"), ensure_ascii=False) + ";\n"
    OUT_PATH.write_text(payload, encoding="utf-8")
    print(f"Generated {len(sigs)} v2 visual signatures -> {OUT_PATH.name} ({OUT_PATH.stat().st_size / 1024.0:.1f} KB)")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Cuts the attached concept sheets into game-ready PNGs + an atlas JSON.

Sprite-sheet slicing idea (row/column gap detection on a keyed background) follows the
slice-strip approach of:
  https://github.com/dmsimon1/AASpriteStacker   (loadSliceStripPixels / slice strips)
  https://github.com/aldegad/sprite-gen         (sheet -> frames pipeline)

Usage: python3 scripts/prep_assets.py <uploads_dir> <castle_ruins_1.jpeg path>
Outputs to public/assets/ (kaelen/, raechal/, ruins/, world_map.jpg, atlas.json).
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/mnt/user-data/uploads')
RUINS1 = Path(sys.argv[2]) if len(sys.argv) > 2 else SRC / 'castle_ruins_1.jpeg'
OUT = Path(__file__).resolve().parent.parent / 'public' / 'assets'


def key_background(im: Image.Image, thresh: int = 46) -> Image.Image:
    """Dark near-black backdrop -> transparent. Only the big border-connected dark region is removed."""
    rgb = np.asarray(im.convert('RGB')).astype(np.int16)
    dark = rgb.max(axis=2) < thresh
    lab, n = ndimage.label(dark)
    if n == 0:
        return im.convert('RGBA')
    sizes = ndimage.sum(dark, lab, range(1, n + 1))
    # background = components that touch the image border or are very large
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.zeros_like(dark)
    for i in range(1, n + 1):
        if i in border or sizes[i - 1] > 4000:
            bg |= lab == i
    # also erase thin dark gaps inside bands (slice separators) already covered above
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    alpha = ndimage.binary_opening(alpha > 0, iterations=1).astype(np.uint8) * 255
    out = np.dstack([np.asarray(im.convert('RGB')), alpha])
    return Image.fromarray(out, 'RGBA')


def runs(occupied: np.ndarray, min_gap: int, min_len: int):
    """Return [(start, end)) runs of True separated by >= min_gap False samples."""
    res, start, gap = [], None, 0
    for i, v in enumerate(occupied):
        if v:
            if start is None:
                start = i
            gap = 0
            last = i
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                if last - start + 1 >= min_len:
                    res.append((start, last + 1))
                start = None
    if start is not None and last - start + 1 >= min_len:
        res.append((start, last + 1))
    return res


def trim(im: Image.Image, pad: int = 2) -> Image.Image:
    bbox = im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
    if not bbox:
        return im
    l, t, r, b = bbox
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def unify(frames, anchor='bottom'):
    """Pad frames to a shared canvas, aligned bottom-center, so animation does not jitter."""
    w = max(f.width for f in frames)
    h = max(f.height for f in frames)
    out = []
    for f in frames:
        c = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        c.paste(f, ((w - f.width) // 2, h - f.height if anchor == 'bottom' else (h - f.height) // 2), f)
        out.append(c)
    return out


def split_cols(keyed: Image.Image, box, min_gap=8, min_len=24):
    x0, y0, x1, y1 = box
    a = np.asarray(keyed.getchannel('A'))[y0:y1, x0:x1] > 20
    return [(x0 + s, x0 + e) for s, e in runs(a.any(axis=0), min_gap, min_len)]


def split_rows(keyed: Image.Image, box, min_gap=4, min_len=20):
    x0, y0, x1, y1 = box
    a = np.asarray(keyed.getchannel('A'))[y0:y1, x0:x1] > 20
    return [(y0 + s, y0 + e) for s, e in runs(a.any(axis=1), min_gap, min_len)]


def save(im: Image.Image, rel: str) -> str:
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p)
    return rel


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    atlas = {'kaelen': {}, 'raechal': {}, 'ruins': {}}

    # ---------- Kaelen ----------
    k = key_background(Image.open(SRC / 'Prince_Kaelen_Vern_Main_Character.jpeg'))
    # stacked layers (vertical slices, top -> bottom)
    stack_rows = split_rows(k, (280, 50, 500, 850), min_gap=3, min_len=30)
    stack = []
    for i, (y0, y1) in enumerate(stack_rows):
        cols = split_cols(k, (280, y0, 500, y1), min_gap=40, min_len=40) or [(280, 500)]
        l, r = cols[0][0], cols[-1][1]
        sl = trim(k.crop((l, y0, r, y1)))
        stack.append({'file': save(sl, f'kaelen/stack_{i}.png'), 'w': sl.width, 'h': sl.height,
                      'y': y0, 'x': l})
    atlas['kaelen']['stack'] = stack

    # walk / turn strip
    walk_cols = split_cols(k, (0, 860, 756, 1090), min_gap=6, min_len=40)
    walk_raw = [trim(k.crop((x0, 860, x1, 1090))) for x0, x1 in walk_cols]
    walk = unify(walk_raw)
    atlas['kaelen']['walk'] = [{'file': save(f, f'kaelen/walk_{i}.png'), 'w': f.width, 'h': f.height}
                               for i, f in enumerate(walk)]

    # poses (shield guard, sword strike w/ gauntlet, sword ready, brace)
    pose_cols = split_cols(k, (0, 1095, 756, 1310), min_gap=6, min_len=40)
    atlas['kaelen']['poseColumnsDetected'] = len(pose_cols)
    fixed = [(25, 195), (195, 395), (395, 560), (560, 720)]
    boxes = fixed if len(pose_cols) != 4 else pose_cols
    poses = unify([trim(k.crop((x0, 1095, x1, 1310))) for x0, x1 in boxes])
    atlas['kaelen']['poses'] = [{'file': save(f, f'kaelen/pose_{i}.png'), 'w': f.width, 'h': f.height,
                                 'name': n} for i, (f, n) in enumerate(zip(poses, ['guard', 'strike', 'ready', 'brace']))]

    # portrait = head slice
    if len(stack) > 1:
        shutil.copy(OUT / stack[1]['file'], OUT / 'kaelen/portrait.png')

    # ---------- RAECHAL ----------
    r = key_background(Image.open(SRC / 'RAECHAL_Wrist_AI_Assistant.jpeg'))
    layer_rows = split_rows(r, (170, 40, 600, 730), min_gap=3, min_len=25)
    layers = []
    for i, (y0, y1) in enumerate(layer_rows):
        cols = split_cols(r, (170, y0, 600, y1), min_gap=60, min_len=30) or [(170, 600)]
        sl = trim(r.crop((cols[0][0], y0, cols[-1][1], y1)))
        layers.append({'file': save(sl, f'raechal/layer_{i}.png'), 'w': sl.width, 'h': sl.height})
    atlas['raechal']['layers'] = layers

    wrist_boxes = [(40, 760, 370, 910), (390, 735, 756, 895), (40, 920, 370, 1070), (390, 890, 756, 1060)]
    atlas['raechal']['wrist'] = []
    for i, b in enumerate(wrist_boxes):
        im = trim(r.crop(b))
        atlas['raechal']['wrist'].append({'file': save(im, f'raechal/wrist_{i}.png'), 'w': im.width, 'h': im.height})

    state_cols = split_cols(r, (0, 1130, 756, 1340), min_gap=10, min_len=40)
    atlas['raechal']['stateColumnsDetected'] = len(state_cols)
    if len(state_cols) != 5:
        state_cols = [(25, 150), (175, 285), (300, 430), (445, 570), (580, 730)]
    atlas['raechal']['states'] = []
    for i, (x0, x1) in enumerate(state_cols):
        im = trim(r.crop((x0, 1130, x1, 1340)))
        atlas['raechal']['states'].append({'file': save(im, f'raechal/state_{i}.png'), 'w': im.width, 'h': im.height})

    # ---------- Castle plates + map ----------
    plates = {1: RUINS1, 2: SRC / 'castle_ruins_2.jpeg', 3: SRC / 'castle_ruins_3.jpeg', 4: SRC / 'castle_ruins_4.jpeg',
              5: SRC / 'castle_ruins_5.jpeg', 6: SRC / 'castle_ruins_6.jpeg', 7: SRC / 'castle_ruins_7.jpeg'}
    (OUT / 'ruins').mkdir(parents=True, exist_ok=True)
    for n, p in plates.items():
        Image.open(p).convert('RGB').save(OUT / 'ruins' / f'ruins_{n}.jpg', quality=88)
        atlas['ruins'][str(n)] = f'ruins/ruins_{n}.jpg'
    Image.open(SRC / 'castle_ruins.jpeg').convert('RGB').save(OUT / 'ruins' / 'tower_exploded.jpg', quality=88)
    Image.open(SRC / 'complete_world_map.jpeg').convert('RGB').save(OUT / 'world_map.jpg', quality=88)
    atlas['worldMap'] = 'world_map.jpg'
    atlas['towerExploded'] = 'ruins/tower_exploded.jpg'

    (OUT / 'atlas.json').write_text(json.dumps(atlas, indent=2))
    print(json.dumps({k2: (len(v) if isinstance(v, list) else v) for k2, v in atlas['kaelen'].items()}))
    print(json.dumps({k2: (len(v) if isinstance(v, list) else v) for k2, v in atlas['raechal'].items()}))


if __name__ == '__main__':
    main()

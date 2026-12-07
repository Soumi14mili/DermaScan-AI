from __future__ import annotations

import argparse
import csv
import json
import os
import re
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Set, Tuple

import numpy as np
from PIL import Image, ImageOps

from ml.datasets.skin_dataset import CONCERN_CLASSES

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}

# Maps dataset class/folder strings -> DermaScan target concern key (or "normal" / None to ignore).
COSMETIC_CLASS_MAP: Dict[str, Optional[str]] = {
    # acne
    "acne": "acne",
    "acne prone skin": "acne",
    "acne_prone_skin": "acne",
    "acne-prone-skin": "acne",
    "blackhead": "acne",
    "blackheads": "acne",
    "whitehead": "acne",
    "whiteheads": "acne",
    "papule": "acne",
    "papules": "acne",
    "pustule": "acne",
    "pustules": "acne",
    "nodule": "acne",
    "nodules": "acne",
    "pimple": "acne",
    "pimples": "acne",
    "comedone": "acne",
    "comedones": "acne",
    # pigmentation
    "darkspot": "pigmentation",
    "darkspots": "pigmentation",
    "dark spot": "pigmentation",
    "dark spots": "pigmentation",
    "dark_spots": "pigmentation",
    "dark-spots": "pigmentation",
    "pigmentation": "pigmentation",
    "hyperpigmentation": "pigmentation",
    "acne mark": "pigmentation",
    "acne marks": "pigmentation",
    "acne_marks": "pigmentation",
    "acne-marks": "pigmentation",
    "freckle": "pigmentation",
    "freckles": "pigmentation",
    "melasma": "pigmentation",
    "stain": "pigmentation",
    "stains": "pigmentation",
    # pores
    "pore": "pores",
    "pores": "pores",
    "enlarged pores": "pores",
    "enlarged_pores": "pores",
    "enlarged-pores": "pores",
    "englared pores": "pores",
    "englarged pores": "pores",
    "englarged_pores": "pores",
    "open pores": "pores",
    "open_pores": "pores",
    # redness
    "redness": "redness",
    "skin redness": "redness",
    "skin_redness": "redness",
    "skinredness": "redness",
    "vascular": "redness",
    "erythema": "redness",
    "flushing": "redness",
    # texture
    "texture": "texture",
    "uneven texture": "texture",
    "acne scar": "texture",
    "acne scars": "texture",
    "acne_scar": "texture",
    "acne-scar": "texture",
    "scar": "texture",
    "scars": "texture",
    "wrinkle": "texture",
    "wrinkles": "texture",
    "roughness": "texture",
    # dryness
    "dry": "dryness",
    "dryness": "dryness",
    "dry skin": "dryness",
    "dry_skin": "dryness",
    "dry-skin": "dryness",
    "flaking": "dryness",
    # darkCircles
    "dark circle": "darkCircles",
    "dark circles": "darkCircles",
    "dark_circle": "darkCircles",
    "dark-circle": "darkCircles",
    "under eye darkness": "darkCircles",
    "eyebag": "darkCircles",
    "eyebags": "darkCircles",
    "eye bag": "darkCircles",
    "eye bags": "darkCircles",
    # explicit negative control (healthy/normal skin sample)
    "normal": "normal",
    "normal skin": "normal",
    "normal_skin": "normal",
    "normal-skin": "normal",
    "clear": "normal",
    "healthy": "normal",
    # non-cosmetic or out-of-scope categories ignored safely
    "burned-skin": None,
    "burned skin": None,
    "oily-skin": None,
    "oily skin": None,
}

ROBOFLOW_DEFAULT_WORKSPACE = "parin-kittipongdaja-vwmn3"
ROBOFLOW_DEFAULT_PROJECT = "skin-problem-detection-multiple-clean"


def normalize_class_label(raw: str) -> Optional[str]:
    key = re.sub(r"[-_]+", " ", raw.strip().lower())
    key = re.sub(r"\s+", " ", key)
    if key in COSMETIC_CLASS_MAP:
        return COSMETIC_CLASS_MAP[key]
    raw_lower = raw.strip().lower()
    if raw_lower in COSMETIC_CLASS_MAP:
        return COSMETIC_CLASS_MAP[raw_lower]
    return None


def _arr_to_dhash_64(arr: np.ndarray) -> int:
    bits = arr[:, 1:] > arr[:, :-1]
    val = 0
    for b in bits.flatten():
        val = (val << 1) | int(bool(b))
    return val


def _compute_dhash_pair(image_path: Path) -> Optional[Tuple[int, int]]:
    """Compute (normal, horizontally-flipped) 64-bit dHashes to detect augmented duplicates."""
    try:
        with Image.open(image_path) as im:
            gray = ImageOps.exif_transpose(im).convert("L").resize((9, 8), Image.Resampling.BILINEAR)
            arr = np.asarray(gray, dtype=np.int16)
        return _arr_to_dhash_64(arr), _arr_to_dhash_64(np.fliplr(arr))
    except Exception:
        return None


def _base_stem_key(image_path: Path) -> str:
    stem = image_path.stem.lower()
    stem = re.sub(r"_jpg\.rf\.[0-9a-f]+$", "", stem)
    stem = re.sub(r"_png\.rf\.[0-9a-f]+$", "", stem)
    stem = re.sub(r"\.rf\.[0-9a-f]+$", "", stem)
    stem = re.sub(r"_(aug|flip|rot|crop|blur)\d*$", "", stem)
    return stem


def assign_subject_ids(image_paths: Sequence[Path], max_hamming: int = 5) -> List[str]:
    """Cluster augmented copies and perceptually near-identical faces into shared subject IDs."""
    n = len(image_paths)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_stem: Dict[str, List[int]] = defaultdict(list)
    hashes: List[Optional[Tuple[int, int]]] = [None] * n
    band_buckets: Dict[Tuple[int, int], List[int]] = defaultdict(list)

    for idx, p in enumerate(image_paths):
        hp = _compute_dhash_pair(p)
        hashes[idx] = hp
        sk = _base_stem_key(p)
        if sk:
            for prev_idx in by_stem.get(sk, [])[-12:]:
                prev_hp = hashes[prev_idx]
                if hp is None or prev_hp is None:
                    union(prev_idx, idx)
                elif min((hp[0] ^ prev_hp[0]).bit_count(), (hp[1] ^ prev_hp[0]).bit_count()) <= 10:
                    union(prev_idx, idx)
            by_stem[sk].append(idx)

        if hp is not None:
            for h_cand in hp:
                for band in range(4):
                    part = (h_cand >> (band * 16)) & 0xFFFF
                    bucket = band_buckets[(band, part)]
                    for prev_idx in bucket[-25:]:
                        prev_hp = hashes[prev_idx]
                        if prev_hp is not None and (
                            (h_cand ^ prev_hp[0]).bit_count() <= max_hamming
                            or (h_cand ^ prev_hp[1]).bit_count() <= max_hamming
                        ):
                            union(prev_idx, idx)
                    bucket.append(idx)

    cluster_to_id: Dict[int, str] = {}
    out: List[str] = []
    for idx in range(n):
        root = find(idx)
        if root not in cluster_to_id:
            cluster_to_id[root] = f"subj_{len(cluster_to_id) + 1:05d}"
        out.append(cluster_to_id[root])
    return out


def safe_extract_zip(zip_path: Path, dest_dir: Path) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_resolved = dest_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            target = (dest_resolved / info.filename).resolve()
            if not str(target).startswith(str(dest_resolved) + os.sep) and target != dest_resolved:
                raise ValueError(f"Unsafe path in archive: {info.filename}")
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as dst:
                dst.write(src.read())
    return dest_dir


def _load_env_key(var_name: str) -> str:
    val = os.getenv(var_name, "").strip()
    if val:
        return val
    try:
        from dotenv import dotenv_values

        for env_file in (Path.home() / ".env", Path(".env"), Path(__file__).resolve().parents[2] / ".env"):
            if env_file.is_file():
                loaded = dotenv_values(env_file)
                if loaded.get(var_name):
                    return str(loaded[var_name]).strip()
    except Exception:
        pass
    return ""


def download_roboflow_dataset(
    output_dir: Path,
    workspace: str = ROBOFLOW_DEFAULT_WORKSPACE,
    project: str = ROBOFLOW_DEFAULT_PROJECT,
    export_format: str = "coco",
) -> Path:
    """Download a Roboflow Universe dataset export using ROBOFLOW_API_KEY from env or .env."""
    api_key = _load_env_key("ROBOFLOW_API_KEY")
    if not api_key:
        raise RuntimeError(
            "ROBOFLOW_API_KEY is not set. Add ROBOFLOW_API_KEY to ~/.env or export the Roboflow ZIP manually via browser."
        )

    try:
        from roboflow import Roboflow

        rf = Roboflow(api_key=api_key)
        proj = rf.workspace(workspace).project(project)
        versions = [int(str(v.version).split("/")[-1]) for v in proj.versions()]
        if not versions:
            raise RuntimeError(f"No downloadable versions found for Roboflow project '{project}'.")
        latest_ver = max(versions)
        extract_dir = output_dir / f"{project}_v{latest_ver}_{export_format}"
        ds = proj.version(latest_ver).download(model_format=export_format, location=str(extract_dir))
        return Path(ds.location)
    except ImportError:
        pass

    meta_url = f"https://api.roboflow.com/{workspace}/{project}?api_key={urllib.parse.quote(api_key)}"
    with urllib.request.urlopen(meta_url, timeout=20) as r:
        meta = json.loads(r.read().decode("utf-8"))

    versions = meta.get("versions") or []
    if not versions:
        raise RuntimeError("No downloadable versions found for this Roboflow project.")
    latest_ver = max(int(str(v.get("id", "1")).split("/")[-1]) for v in versions)

    export_url = (
        f"https://api.roboflow.com/{workspace}/{project}/{latest_ver}/{export_format}"
        f"?api_key={urllib.parse.quote(api_key)}"
    )
    with urllib.request.urlopen(export_url, timeout=30) as r:
        exp = json.loads(r.read().decode("utf-8"))

    dl_link = ((exp.get("export") or {}).get("link")) or ""
    if not dl_link:
        raise RuntimeError("Roboflow export endpoint did not return a download URL.")

    zip_target = output_dir / f"{project}_v{latest_ver}_{export_format}.zip"
    zip_target.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(dl_link, zip_target)
    extract_dir = output_dir / f"{project}_v{latest_ver}_{export_format}"
    return safe_extract_zip(zip_target, extract_dir)


def _collect_coco_records(base_dir: Path) -> Tuple[List[Tuple[Path, Dict[str, int]]], Set[str]]:
    coco_files = sorted(base_dir.rglob("_annotations.coco.json"))
    if not coco_files:
        return [], set()

    rows: List[Tuple[Path, Dict[str, int]]] = []
    covered_concerns: Set[str] = set()

    for coco_path in coco_files:
        data = json.loads(coco_path.read_text(encoding="utf-8"))
        cat_map: Dict[int, Optional[str]] = {}
        for cat in data.get("categories", []):
            mapped = normalize_class_label(str(cat.get("name", "")))
            cat_map[int(cat["id"])] = mapped
            if mapped and mapped != "normal":
                covered_concerns.add(mapped)

        img_annots: Dict[int, Set[str]] = defaultdict(set)
        for ann in data.get("annotations", []):
            mapped = cat_map.get(int(ann["category_id"]))
            if mapped and mapped != "normal":
                img_annots[int(ann["image_id"])].add(mapped)

        for img_meta in data.get("images", []):
            img_file = coco_path.parent / str(img_meta["file_name"])
            if not img_file.is_file():
                continue
            pos = img_annots.get(int(img_meta["id"]), set())
            rows.append((img_file, {c: (1 if c in pos else 0) for c in CONCERN_CLASSES}))

    return rows, covered_concerns


def _parse_yolo_names(yaml_path: Path) -> Dict[int, str]:
    text = yaml_path.read_text(encoding="utf-8")
    names: Dict[int, str] = {}
    lines = text.splitlines()
    in_names = False
    list_idx = 0
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped.startswith("names:"):
            in_names = True
            rest = stripped.split(":", 1)[1].strip()
            if rest.startswith("[") and rest.endswith("]"):
                inner = rest[1:-1]
                for i, item in enumerate(inner.split(",")):
                    names[i] = item.strip().strip("'\"")
                in_names = False
            continue
        if in_names:
            if not line.startswith((" ", "\t", "-")):
                break
            if stripped.startswith("- "):
                names[list_idx] = stripped[2:].strip().strip("'\"")
                list_idx += 1
            elif ":" in stripped:
                k, v = stripped.split(":", 1)
                if k.strip().isdigit():
                    names[int(k.strip())] = v.strip().strip("'\"")
    return names


def _collect_yolo_records(base_dir: Path) -> Tuple[List[Tuple[Path, Dict[str, int]]], Set[str]]:
    yaml_files = sorted(base_dir.rglob("data.yaml"))
    if not yaml_files:
        return [], set()

    names = _parse_yolo_names(yaml_files[0])
    idx_to_concern: Dict[int, Optional[str]] = {}
    covered_concerns: Set[str] = set()
    for idx, cname in names.items():
        mapped = normalize_class_label(cname)
        idx_to_concern[idx] = mapped
        if mapped and mapped != "normal":
            covered_concerns.add(mapped)

    rows: List[Tuple[Path, Dict[str, int]]] = []
    for img_path in sorted(base_dir.rglob("*")):
        if not img_path.is_file() or img_path.suffix.lower() not in IMAGE_EXTS:
            continue
        parts = list(img_path.parts)
        lbl_path = None
        if "images" in parts:
            rev = len(parts) - 1 - parts[::-1].index("images")
            cand_parts = parts[:rev] + ["labels"] + parts[rev + 1 :]
            lbl_path = Path(*cand_parts).with_suffix(".txt")
        else:
            lbl_path = img_path.with_suffix(".txt")

        pos: Set[str] = set()
        if lbl_path and lbl_path.is_file():
            for line in lbl_path.read_text(encoding="utf-8").splitlines():
                tokens = line.strip().split()
                if tokens and tokens[0].isdigit():
                    mapped = idx_to_concern.get(int(tokens[0]))
                    if mapped and mapped != "normal":
                        pos.add(mapped)
        rows.append((img_path, {c: (1 if c in pos else 0) for c in CONCERN_CLASSES}))

    return rows, covered_concerns


def _collect_folder_records(base_dir: Path) -> Tuple[List[Tuple[Path, Dict[str, int]]], Set[str]]:
    rows_raw: List[Tuple[Path, str]] = []
    covered_concerns: Set[str] = set()

    for img_path in sorted(base_dir.rglob("*")):
        if not img_path.is_file() or img_path.suffix.lower() not in IMAGE_EXTS:
            continue
        folder_name = img_path.parent.name
        mapped = normalize_class_label(folder_name)
        if mapped is None:
            continue
        if mapped != "normal":
            covered_concerns.add(mapped)
        rows_raw.append((img_path, mapped))

    rows: List[Tuple[Path, Dict[str, int]]] = []
    for img_path, mapped in rows_raw:
        label_dict = {
            c: (0 if mapped == "normal" else (1 if c == mapped else 0))
            for c in CONCERN_CLASSES
        }
        rows.append((img_path, label_dict))
    return rows, covered_concerns


def prepare_manifest(
    input_dir: Path,
    root_dir: Path,
    output_manifest: Path,
) -> Dict[str, object]:
    """Detect COCO / YOLO / Folder structure, prevent duplicate leakage, and write manifest.csv."""
    rows, covered = _collect_coco_records(input_dir)
    layout = "coco"
    if not rows:
        rows, covered = _collect_yolo_records(input_dir)
        layout = "yolo"
    if not rows:
        rows, covered = _collect_folder_records(input_dir)
        layout = "folder"
    if not rows:
        raise RuntimeError(f"No recognized labeled images found in {input_dir}.")
    if not covered:
        raise RuntimeError("No target facial cosmetic concerns mapped from dataset labels.")

    image_paths = [r[0] for r in rows]
    subject_ids = assign_subject_ids(image_paths)

    output_manifest.parent.mkdir(parents=True, exist_ok=True)
    root_resolved = root_dir.resolve()
    class_positive_counts: Dict[str, int] = {c: 0 for c in CONCERN_CLASSES}

    with open(output_manifest, "w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["image_path", "subject_id", *CONCERN_CLASSES])
        for (img_path, label_dict), subj_id in zip(rows, subject_ids):
            try:
                rel = img_path.resolve().relative_to(root_resolved).as_posix()
            except ValueError:
                rel = str(img_path.resolve())
            row_vals: List[object] = [rel, subj_id]
            for c in CONCERN_CLASSES:
                if c not in covered:
                    row_vals.append(-1)
                else:
                    v = int(label_dict[c])
                    class_positive_counts[c] += v
                    row_vals.append(v)
            writer.writerow(row_vals)

    return {
        "layout": layout,
        "total_images": len(rows),
        "unique_subjects": len(set(subject_ids)),
        "covered_concerns": sorted(covered),
        "masked_concerns": [c for c in CONCERN_CLASSES if c not in covered],
        "positive_counts": class_positive_counts,
        "manifest_path": str(output_manifest),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare DermaScan AI facial dataset manifest.csv.")
    parser.add_argument("--input-dir", help="Extracted dataset directory (COCO, YOLO, or class folders).")
    parser.add_argument("--zip-path", help="Local dataset ZIP archive to extract into ml/datasets/.")
    parser.add_argument(
        "--download-roboflow",
        action="store_true",
        help="Download Roboflow CC BY 4.0 multi-source dataset using ROBOFLOW_API_KEY in env or .env.",
    )
    parser.add_argument("--workspace", default=ROBOFLOW_DEFAULT_WORKSPACE)
    parser.add_argument("--project", default=ROBOFLOW_DEFAULT_PROJECT)
    parser.add_argument("--root-dir", default="ml/datasets")
    parser.add_argument("--output", default="ml/datasets/manifest.csv")
    args = parser.parse_args()

    root_dir = Path(args.root_dir)
    if args.download_roboflow:
        dataset_dir = download_roboflow_dataset(
            root_dir,
            workspace=args.workspace,
            project=args.project,
        )
    elif args.zip_path:
        zpath = Path(args.zip_path)
        dataset_dir = safe_extract_zip(zpath, root_dir / zpath.stem)
    elif args.input_dir:
        dataset_dir = Path(args.input_dir)
    else:
        raise SystemExit("Provide --input-dir, --zip-path, or --download-roboflow.")

    summary = prepare_manifest(dataset_dir, root_dir=root_dir, output_manifest=Path(args.output))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()

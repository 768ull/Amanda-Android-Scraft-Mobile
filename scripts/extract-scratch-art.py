#!/usr/bin/env python3
"""Extract Scratch costume artwork and build labeled contact sheets for icon review."""
import io
import json
import re
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(".")
OUT = Path("scratch-art-review")
RAW = OUT / "original-costumes"
PREVIEWS = OUT / "contact-sheets"
RAW.mkdir(parents=True, exist_ok=True)
PREVIEWS.mkdir(parents=True, exist_ok=True)

TILE_W, TILE_H = 260, 190
IMAGE_BOX = (TILE_W - 20, 125)
COLUMNS = 4
PER_PAGE = 24

def safe_name(value):
    value = re.sub(r"[^A-Za-z0-9._-]+", "_", str(value)).strip("._")
    return value[:70] or "unnamed"

def open_costume(data, fmt):
    fmt = fmt.lower()
    if fmt == "svg":
        import cairosvg
        png = cairosvg.svg2png(bytestring=data, output_width=420)
        return Image.open(io.BytesIO(png)).convert("RGBA")
    return Image.open(io.BytesIO(data)).convert("RGBA")

def make_sheet(items, destination, page_number):
    rows = (len(items) + COLUMNS - 1) // COLUMNS
    sheet = Image.new("RGB", (COLUMNS * TILE_W, rows * TILE_H), "#252525")
    draw = ImageDraw.Draw(sheet)
    for i, item in enumerate(items):
        x = (i % COLUMNS) * TILE_W
        y = (i // COLUMNS) * TILE_H
        image = item["preview"].copy()
        image.thumbnail(IMAGE_BOX, Image.Resampling.LANCZOS)
        px = x + (TILE_W - image.width) // 2
        py = y + 5 + (125 - image.height) // 2
        sheet.paste(image, (px, py), image if image.mode == "RGBA" else None)
        label = f'{item["target"]} / {item["costume"]}'
        draw.text((x + 7, y + 134), label[:42], fill="white")
        draw.text((x + 7, y + 153), item["source"][:42], fill="#bbbbbb")
        draw.text((x + 7, y + 172), item["format"].upper(), fill="#bbbbbb")
    sheet.save(destination, quality=92)

projects = sorted(ROOT.glob("*.sb3"))
if len(projects) != 3:
    raise SystemExit(f"Expected exactly 3 .sb3 projects, found {len(projects)}")

index = []
for project_path in projects:
    project_key = safe_name(project_path.stem)
    project_out = RAW / project_key
    project_out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(project_path) as archive:
        project = json.loads(archive.read("project.json"))
        entries = set(archive.namelist())
        visual_items = []
        for ti, target in enumerate(project.get("targets", [])):
            target_name = target.get("name", f"target-{ti}")
            target_out = project_out / f"{ti:02d}-{safe_name(target_name)}"
            target_out.mkdir(parents=True, exist_ok=True)
            for ci, costume in enumerate(target.get("costumes", [])):
                fmt = (costume.get("dataFormat") or "").lower()
                asset_id = costume.get("assetId")
                archive_name = costume.get("md5ext") or (f"{asset_id}.{fmt}" if asset_id else "")
                if not archive_name or archive_name not in entries:
                    continue
                data = archive.read(archive_name)
                file_name = f"{ci:02d}-{safe_name(costume.get('name', f'costume-{ci}'))}.{fmt}"
                (target_out / file_name).write_bytes(data)
                record = {
                    "project": project_path.name,
                    "target": target_name,
                    "costume": costume.get("name", f"costume-{ci}"),
                    "format": fmt,
                    "asset": archive_name,
                    "bytes": len(data),
                    "path": str(target_out / file_name),
                }
                if any(k in (target_name + " " + str(costume.get("name", "")) + " " + archive_name).lower()
                       for k in ("icon", "logo", "cover", "title")):
                    record["name_looks_like_icon"] = True
                index.append(record)
                try:
                    preview = open_costume(data, fmt)
                    visual_items.append({
                        "target": target_name,
                        "costume": costume.get("name", f"costume-{ci}"),
                        "format": fmt,
                        "source": archive_name,
                        "preview": preview,
                    })
                except Exception as exc:
                    record["preview_error"] = str(exc)[:180]
        for page, start in enumerate(range(0, len(visual_items), PER_PAGE), 1):
            make_sheet(
                visual_items[start:start + PER_PAGE],
                PREVIEWS / f"{project_key}-page-{page:02d}.jpg",
                page
            )

(OUT / "asset-index.json").write_text(
    json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8"
)
print(f"Projects: {len(projects)}")
print(f"Costume assets extracted: {len(index)}")
print("Contact sheets:")
for path in sorted(PREVIEWS.glob("*.jpg")):
    print(path)

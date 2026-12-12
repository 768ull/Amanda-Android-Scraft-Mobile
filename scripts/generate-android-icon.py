#!/usr/bin/env python3
"""Build full-size launcher icons from the original Amandi Stage/Menu artwork."""
from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image

SOURCE = Path(
    "scratch-art-review/original-costumes/"
    "Amandi_the_Adventurer_mobile_ripoff_V_1.7_DEMO_1/"
    "00-Stage/02-Menu.svg"
)
RESOURCE_ROOT = Path("app/src/main/res")
BACKGROUND = (79, 0, 255)  # Original Scratch stage purple.
DENSITIES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def main():
    if not SOURCE.is_file():
        raise SystemExit(f"Official Stage/Menu artwork not found: {SOURCE}")

    # Crop the original logo and characters, excluding empty stage margins and footer.
    rendered = cairosvg.svg2png(url=str(SOURCE), output_width=954, output_height=714)
    stage = Image.open(BytesIO(rendered)).convert("RGB")
    artwork = stage.crop((190, 135, 760, 565))

    for directory, size in DENSITIES.items():
        canvas = Image.new("RGB", (size, size), BACKGROUND)
        inset = max(2, round(size * 0.045))
        fitted = artwork.copy()
        fitted.thumbnail((size - inset * 2, size - inset * 2), Image.Resampling.LANCZOS)
        canvas.paste(fitted, ((size - fitted.width) // 2, (size - fitted.height) // 2))

        destination = RESOURCE_ROOT / directory / "ic_launcher.png"
        destination.parent.mkdir(parents=True, exist_ok=True)
        canvas.save(destination, format="PNG", optimize=True)

        with Image.open(destination) as check:
            check.verify()
        with Image.open(destination) as check:
            if check.size != (size, size) or check.mode != "RGB":
                raise RuntimeError(f"Invalid launcher icon: {destination}")
        print(f"Generated {destination}: {size}x{size}, {destination.stat().st_size} bytes")


if __name__ == "__main__":
    main()

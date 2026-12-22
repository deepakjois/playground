# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Makes the looping preview in the README from the finished film.

    npm run video:webp

GitHub does not play videos stored in a repository, but it does show animated
WebP images. FFmpeg decodes and scales the film; Pillow writes the WebP, since
many FFmpeg builds cannot.
"""
import argparse
import subprocess
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument("--film", default=root / "Winter-Camera-Drift.mp4")
parser.add_argument("--out", default=root / "docs" / "film-preview.webp")
parser.add_argument("--size", type=int, default=480, help="width and height in pixels")
parser.add_argument("--fps", type=int, default=15)
parser.add_argument("--quality", type=int, default=60, help="0 to 100")
args = parser.parse_args()

size = args.size
raw = subprocess.run(
    ["ffmpeg", "-v", "error", "-i", str(args.film)]
    + ["-vf", f"fps={args.fps},scale={size}:{size}:flags=lanczos"]
    + ["-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    check=True,
    stdout=subprocess.PIPE,
).stdout
step = size * size * 3
frames = [
    Image.frombytes("RGB", (size, size), raw[i : i + step])
    for i in range(0, len(raw), step)
]
# Whole milliseconds per frame, rounded so that the total length is right.
times = [round(i * 1000 / args.fps) for i in range(len(frames) + 1)]
frames[0].save(
    args.out,
    save_all=True,
    append_images=frames[1:],
    duration=[b - a for a, b in zip(times, times[1:])],
    loop=0,
    quality=args.quality,
    method=4,
)
megabytes = Path(args.out).stat().st_size / 1e6
print(f"Saved {args.out} ({len(frames)} frames, {megabytes:.1f} MB)")

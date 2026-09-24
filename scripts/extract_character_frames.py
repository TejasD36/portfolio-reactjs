#!/usr/bin/env python3
"""Inspect character.mp4 and export a crisp, browser-ready frame sequence.

The source is intentionally decoded once at build time. The browser only loads
the resulting WebP stills and never seeks or plays the MP4.
"""

from pathlib import Path
import argparse
import json

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]

# The source is an 8-second, 24 fps turntable. These are the inspected pose
# anchors (the neutral pose is the final source frame). Keeping this map next
# to the exporter makes the source timeline auditable and reproducible.
POSE_FRAME_NUMBERS = {
    "UP": 24,
    "UP-RIGHT": 0,
    "RIGHT": 168,
    "DOWN-RIGHT": 144,
    "DOWN": 120,
    "DOWN-LEFT": 96,
    "LEFT": 72,
    "UP-LEFT": 48,
    "CENTER": 191,
}


def inspect_video(video_path: Path):
    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise RuntimeError(f"Could not open {video_path}")

    count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))

    # Video corners are background-only for this source. Average a small patch
    # to avoid compression noise and report the exact sampled RGB color.
    capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
    ok, first = capture.read()
    if not ok:
        raise RuntimeError("Could not read the first video frame")
    patch = first[2: min(18, height), 2: min(18, width)]
    background_bgr = np.median(patch.reshape(-1, 3), axis=0).round().astype(int)
    background_rgb = tuple(int(channel) for channel in background_bgr[::-1])

    print(json.dumps({
        "frame_count": count,
        "fps": fps,
        "width": width,
        "height": height,
        "duration_seconds": round(count / fps, 4) if fps else None,
        "background_rgb": background_rgb,
        "background_hex": "#%02x%02x%02x" % background_rgb,
        "pose_frame_numbers": POSE_FRAME_NUMBERS,
    }, indent=2))
    capture.release()
    return count, fps, width, height, background_rgb


def export_frames(video_path: Path, output_dir: Path, count: int = 64):
    capture = cv2.VideoCapture(str(video_path))
    total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    if total < count:
        raise RuntimeError(f"Source has {total} frames; {count} frames are required")

    output_dir.mkdir(parents=True, exist_ok=True)
    frame_numbers = np.linspace(0, total - 1, count).round().astype(int)
    exported = []

    for index, frame_number in enumerate(frame_numbers):
        capture.set(cv2.CAP_PROP_POS_FRAMES, int(frame_number))
        ok, frame = capture.read()
        if not ok:
            raise RuntimeError(f"Could not decode source frame {frame_number}")
        destination = output_dir / f"frame-{index:02d}.webp"
        if not cv2.imwrite(str(destination), frame, [cv2.IMWRITE_WEBP_QUALITY, 96]):
            raise RuntimeError(f"Could not write {destination}")
        exported.append({"index": index, "source_frame": int(frame_number)})

    # The final source frame is the neutral, direct-to-camera pose.
    capture.set(cv2.CAP_PROP_POS_FRAMES, total - 1)
    ok, center = capture.read()
    if not ok:
        raise RuntimeError("Could not decode the center frame")
    cv2.imwrite(str(output_dir / "center.webp"), center, [cv2.IMWRITE_WEBP_QUALITY, 96])
    capture.release()

    (output_dir / "frame-map.json").write_text(json.dumps({
        "count": count,
        "trajectory": exported,
        "pose_frame_numbers": POSE_FRAME_NUMBERS,
        "center_source_frame": total - 1,
    }, indent=2) + "\n")
    print(f"Exported {count} trajectory frames and center.webp to {output_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", type=Path, default=ROOT / "public/character.mp4")
    parser.add_argument("--output", type=Path, default=ROOT / "public/frames")
    parser.add_argument("--export", action="store_true")
    args = parser.parse_args()

    inspect_video(args.video)
    if args.export:
        export_frames(args.video, args.output)

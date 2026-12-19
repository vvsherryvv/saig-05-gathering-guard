"""Stateless sequence evaluation. All times are observation times, never CPU time."""

from threading import Lock

import torch

device = (
    "mps"
    if torch.backends.mps.is_available()
    else "cuda"
    if torch.cuda.is_available()
    else "cpu"
)
lock = Lock()


def detect(model, img):
    with lock:
        result = model.predict(
            img,
            device=device,
            classes=[0],
            conf=0.26,
            imgsz=1152,
            iou=0.55,
            verbose=False,
        )[0]
        boxes = result.boxes.xyxyn.cpu().tolist()
    # Torso center instead of bottom edge to reduce truncation sensitivity.
    return [[round((a + c) / 2, 5), round(0.5 * (b + d), 5)] for a, b, c, d in boxes]

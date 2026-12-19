"""Loopback-only static image processing for the #05 demo."""

import os

os.environ["ULTRALYTICS_OFFLINE"] = "true"
os.environ["YOLO_OFFLINE"] = "true"
from contextlib import asynccontextmanager
from threading import Lock
from pathlib import Path
from io import BytesIO
import time

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from PIL import Image, ImageOps
from PIL.Image import (
    open as open_static_image,
)  # before detector registers optional decoders
import torch
from ultralytics import YOLO
from app.rules import Series, evaluate

BASE = Path(__file__).resolve().parents[1]
device = (
    "mps"
    if torch.backends.mps.is_available()
    else "cuda" if torch.cuda.is_available() else "cpu"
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


@asynccontextmanager
async def lifespan(app):
    path = BASE / "models/yolo11m.pt"
    if not path.is_file():
        raise RuntimeError("Missing local models/yolo11m.pt")
    app.state.model = YOLO(str(path))
    detect(app.state.model, Image.new("RGB", (380, 252)))
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)
for folder in ("static", "sample_data"):
    app.mount("/" + folder, StaticFiles(directory=BASE / folder))


@app.get("/")
def index():
    return FileResponse(BASE / "static/index.html")


@app.get("/api/status")
def status():
    return dict(device=device, model="YOLO11m", offline=True, review_required=True)


@app.post("/api/analyze")
def analyze(file: UploadFile):
    start = time.perf_counter()
    raw = file.file.read(16 * 1024**2 + 1)
    if len(raw) > 16 * 1024**2:
        raise HTTPException(413, "单张图片限 16 MB")
    try:
        with open_static_image(BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as im:
            if im.width * im.height > 24_000_000 or getattr(im, "is_animated", False):
                raise HTTPException(422, "仅支持 2400 万像素以内的静态图片")
            img = ImageOps.exif_transpose(im).convert("RGB")
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "请上传有效的 JPG、PNG、WebP 静态图片")
    points = detect(app.state.model, img)
    return dict(points=points, ms=round(1000 * (time.perf_counter() - start), 1))


@app.post("/api/evaluate")
def run(series: Series):
    return evaluate(series)

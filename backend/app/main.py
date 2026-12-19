"""Loopback-only static image processing for the #05 demo."""

import os

os.environ["ULTRALYTICS_OFFLINE"] = "true"
os.environ["YOLO_OFFLINE"] = "true"
import time
from contextlib import asynccontextmanager
from io import BytesIO

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps
from PIL.Image import (
    open as open_static_image,
)  # before detector registers optional decoders
from starlette.middleware.trustedhost import TrustedHostMiddleware
from ultralytics import YOLO

from backend.app.api.schemas import Series
from backend.app.core.config import BASE
from backend.app.services.detection import detect, device
from backend.app.services.gathering import evaluate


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
    app.mount(
        "/" + folder,
        StaticFiles(directory=BASE / ("frontend" if folder == "static" else folder)),
    )


@app.get("/")
def index():
    return FileResponse(BASE / "frontend/index.html")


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

#!/bin/bash
set -eu
cd "$(dirname "$0")"
export ULTRALYTICS_OFFLINE=true YOLO_OFFLINE=true
exec .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port "${PORT:-8050}"

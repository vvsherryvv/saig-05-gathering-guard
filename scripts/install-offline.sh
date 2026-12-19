#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
python3.12 -c 'import platform; assert platform.machine()=="arm64", "Requires Apple Silicon arm64 Python 3.12"'
echo "d5ffc1a674953a08e11a8d21e022781b1b23a19b730afc309290bd9fb5305b95  models/yolo11m.pt" | shasum -a 256 -c -
python3.12 -m venv "${VENV_DEST:-.venv}"
"${VENV_DEST:-.venv}/bin/python" -m pip install --no-index --find-links=wheelhouse -r requirements-macos.lock

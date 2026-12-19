FROM python:3.12-slim

WORKDIR /workspace
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ULTRALYTICS_OFFLINE=true \
    YOLO_OFFLINE=true

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/
COPY configs/ ./configs/
COPY models/ ./models/
COPY frontend/ ./frontend/
COPY sample_data/ ./sample_data/

EXPOSE 8050
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8050"]

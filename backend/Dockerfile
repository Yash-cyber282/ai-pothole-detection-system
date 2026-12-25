FROM python:3.11-slim

WORKDIR /app

# System libraries for OpenCV, FFmpeg H.264 transcoding, and PyTorch runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
# Copies best.pt when uploaded alongside Dockerfile (e.g., Hugging Face Spaces);
# won't fail when best.pt is mounted via docker-compose volume instead.
COPY best.pt* ./

RUN mkdir -p uploads results app/database /tmp/ultralytics /tmp/matplotlib \
    && chmod -R 777 uploads results app/database /tmp/ultralytics /tmp/matplotlib

ENV YOLO_CONFIG_DIR=/tmp/ultralytics \
    MPLCONFIGDIR=/tmp/matplotlib \
    MODEL_PATH=/app/best.pt

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

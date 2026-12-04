# Hosted demo (Railway): the FastAPI planner, both dashboards and the ElevenLabs speech proxy.
# The React dashboard is served from the committed build in frontend/dist, so no Node step.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY data data
COPY frontend frontend
# Railway sets PORT. Secrets (ELEVENLABS_API_KEY) come only from the service's variables.
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]

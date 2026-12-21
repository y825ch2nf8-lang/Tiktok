# Backend: Scanner, Agenten, Risk-Engine, Paper-/Live-Broker, API (FastAPI) auf Port 8000.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Nur Laufzeit-Pakete (Test-Pakete bleiben draußen)
COPY requirements.txt .
RUN grep -v '^pytest' requirements.txt > /tmp/requirements.txt \
    && pip install -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt

COPY app ./app
COPY config.yaml pyproject.toml ./

# Eigener Benutzer ohne Root-Rechte; data/ (DB-Fallback, API-Token, Log) liegt im Volume
RUN useradd --create-home --uid 10001 trader \
    && mkdir -p /app/data \
    && chown trader:trader /app/data
USER trader

# Im Container auf allen Schnittstellen lauschen; nach außen veröffentlicht docker-compose nur 127.0.0.1
ENV API_HOST=0.0.0.0
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)" || exit 1

CMD ["python", "-m", "app", "run"]

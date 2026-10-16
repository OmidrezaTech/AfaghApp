# syntax=docker/dockerfile:1.7

FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt .
# Keep downloaded wheels between builds and retry transient DNS/network failures.
RUN --mount=type=cache,target=/root/.cache/pip,sharing=locked \
    pip install --disable-pip-version-check --retries 10 --timeout 60 -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

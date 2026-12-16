ARG PYTHON_IMAGE=python:3.12-slim
FROM ${PYTHON_IMAGE} AS builder
WORKDIR /build
COPY requirements.txt requirements.lock ./
RUN --mount=type=cache,target=/root/.cache/pip \
    python -m venv /opt/venv && \
    PIP_DEFAULT_TIMEOUT=90 /opt/venv/bin/pip install --disable-pip-version-check -r requirements.lock

FROM ${PYTHON_IMAGE} AS runner
WORKDIR /app
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
RUN groupadd --gid 10001 afagh && useradd --uid 10001 --gid afagh --no-create-home afagh \
    && mkdir -p /app/uploads /app/logs /app/secrets \
    && chown -R afagh:afagh /app
COPY --from=builder /opt/venv /opt/venv
COPY --chown=afagh:afagh app ./app
USER afagh
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]

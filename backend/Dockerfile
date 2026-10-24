FROM public.ecr.aws/docker/library/python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt .
COPY wheelhouse/ /tmp/wheelhouse/
# Install from wheels downloaded on the host; Docker build containers cannot resolve DNS on some VPS networks.
RUN pip install --no-index --find-links=/tmp/wheelhouse --disable-pip-version-check -r requirements.txt \
    && rm -rf /tmp/wheelhouse

COPY . .

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

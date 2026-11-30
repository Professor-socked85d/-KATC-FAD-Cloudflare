FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 FAD_SECURE_COOKIE=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py wsgi.py index.html seed.json ./
COPY static/ ./static/
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-8080} --workers 1 --threads 8 --timeout 30 --access-logfile - wsgi:application"]

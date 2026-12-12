# --- Stage 1: build the React frontend into app/static/dist ---
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# vite.config.ts writes to ../app/static/dist, i.e. /src/app/static/dist
RUN npm run build

# --- Stage 2: Python runtime ---
FROM python:3.14-alpine3.21

# Update system packages to fix vulnerabilities and add necessary build dependencies
RUN apk update && \
    apk upgrade && \
    apk add --no-cache --virtual .build-deps gcc musl-dev

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Copy requirements first for better caching
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && \
    apk del .build-deps

# Copy the application, then the built frontend
COPY . .
COPY --from=frontend /src/app/static/dist ./app/static/dist

# Data directory for SQLite (mount a volume here; set DATABASE_URL=sqlite:////data/set.db)
RUN mkdir -p /data

# Set environment variables
ENV PORT=8001

EXPOSE 8001

# Start the application
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]

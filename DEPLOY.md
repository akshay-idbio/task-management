# WorkLog Docker deployment

## 1. Copy files
Place `docker-compose.yml` and `.env` in the project root, beside `frontend/` and `backend/`.

Copy:
- `frontend/Dockerfile` -> project `frontend/Dockerfile`
- `frontend/nginx.conf` -> project `frontend/nginx.conf`
- `frontend/.dockerignore` -> project `frontend/.dockerignore`
- `backend/Dockerfile` -> project `backend/Dockerfile`
- `backend/.dockerignore` -> project `backend/.dockerignore`
- `api.js` -> project `frontend/src/api.js`

## 2. Create environment file

```bash
cp .env.example .env
openssl rand -hex 32
```

Paste the generated value as `JWT_SECRET` in `.env`.

For another server, set:

```env
VITE_API_BASE_URL=http://SERVER_IP:8011
```

## 3. Build and start

```bash
docker compose up -d --build
```

## 4. Check

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f frontend
curl http://localhost:8011/health
```

Open frontend: `http://localhost:3008`
Backend docs: `http://localhost:8011/docs`

## 5. Seed the first admin, only when needed

```bash
docker compose exec backend python seed.py
```

## 6. Common commands

```bash
# Rebuild after code changes
docker compose up -d --build

# Restart only backend
docker compose restart backend

# Stop without deleting MongoDB data
docker compose down

# WARNING: removes MongoDB data too
docker compose down -v
```

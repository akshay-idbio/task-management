# WorkLog — Daily Work Status & Task Tracker

Dark, dev-tool styled work tracker with flexible org hierarchy, task assign/accept/reject flow,
daily status updates, and a team dashboard with per-person progress cards.

Stack: React (Vite) · FastAPI · MongoDB

## Run locally

### 1. Start MongoDB
Any of these works:
- Installed locally: `sudo systemctl start mongod`
- Docker: `docker run -d -p 27017:27017 --name worklog-mongo mongo:7`

### 2. Backend (FastAPI)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # edit JWT_SECRET for production
python seed.py                  # creates first admin user
uvicorn app.main:app --reload --port 8000
```
API docs: http://localhost:8000/docs

Seed login → email: `admin@company.com`  password: `admin123` (change it!)

### 3. Frontend (React)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and log in as admin.

## First steps in the app
1. Log in as admin → go to **People** → add your managers/team leads (reports to: Admin)
2. Log in as a manager → add their developers under them (**People** page)
3. Assign tasks (**Assign task**) → employees accept/reject from **My tasks**
4. Employees log **Daily updates** → managers watch everything from **Team view**

## How permissions work
- No fixed roles. Every user has `reports_to` → forms a tree of any depth.
- You can assign tasks to / see the work of anyone **below you** in the tree.
- `hierarchy_path` (array of ancestor IDs) makes "everyone under me" a single indexed query.
- `is_admin` flag = sees the whole company regardless of tree position.

## Production notes (for your Linux server, later)
- Frontend: `npm run build` → serve `dist/` via Nginx
- Backend: gunicorn with uvicorn workers behind Nginx reverse proxy
- Set a strong `JWT_SECRET` in `.env`, enable HTTPS
- Change the API base URL in `frontend/src/api.js` from localhost to your domain
# task-management

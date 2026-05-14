```markdown
# WS Messenger — FastAPI + Redis + Vanilla JS

A real-time chat application built with FastAPI WebSockets, Redis pub/sub, and plain JavaScript. No frontend frameworks.

## Structure

```
messenger/
├── backend/
│   └── main.py        # FastAPI + WebSockets + Redis pub/sub
├── frontend/
│   └── index.html     # Vanilla JS, no frameworks (AI-generated)
├── docker-compose.yml # Redis
└── requirements.txt
```

## Getting Started

```bash
# 1. Start Redis
docker compose up -d

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start the server (from backend/ directory)
cd backend
uvicorn main:app --reload

# 4. Open http://localhost:8000
# Try opening it in two tabs — they will see each other!
```

## How It Works

```
[Tab A] → ws.send("hello")
     ↓
[FastAPI] → redis.publish("chat", {...})
     ↓
[Redis pub/sub] → notifies all subscribers
     ↓
[redis_listener] → manager.broadcast_local(msg)
     ↓
[Tab A + Tab B] ← ws.send(msg)
```

## Why Redis?

Without Redis: one process = one list of connections.  
With Redis: multiple workers (`uvicorn --workers 4`) communicate through a single channel.  
This is the foundation of horizontal scaling.

## Stack

- **Backend** — FastAPI, WebSockets, redis-py (asyncio), python-dotenv
- **Frontend** — HTML/CSS/JS, no frameworks, AI-generated
- **Infrastructure** — Redis (via Docker), Uvicorn

## Things to Try

- [ ] Open in 3 tabs with different usernames
- [ ] Close one tab — everyone sees a system message
- [ ] Inspect traffic: DevTools → Network → WS → Messages tab
- [ ] In redis-cli: `SUBSCRIBE chat` — see raw messages in real time
```
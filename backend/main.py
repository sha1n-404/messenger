import asyncio
import json
import os

import redis.asyncio as aioredis
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles

from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

REDIS_URL = os.getenv('REDIS_URL')
CHANNEL = os.getenv('CHANNEL')

async def get_redis():
    return await aioredis.from_url(REDIS_URL, decode_responses=True) # type: ignore

class ConnectManager:
    def __init__(self):
        self.activate: dict[str, WebSocket] = {}
        
    async def connect(self, username: str, ws: WebSocket):
        await ws.accept()
        self.activate[username] = ws
    def disconnect(self, username: str):
        self.activate.pop(username, None)
        
    async def broadcast_local(self, message: str):
        dead = []
        
        for username, ws in self.activate.items():
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(username)
                
        for u in dead:
            self.disconnect(u)
            
manager = ConnectManager()


async def redis_listner():
    sub = await get_redis()
    pubsub = sub.pubsub()
    await pubsub.subscribe(CHANNEL) # type: ignore
    print('Redis listener started')
    
    while True:
        try:
            raw = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
            if raw and raw["type"] == 'message':
                print(f'Redis take it: {raw}')
                await manager.broadcast_local(raw['data'])
            await asyncio.sleep(0.01)
        except Exception as e:
            print(f'Miss listener: {e}')
            await asyncio.sleep(1)
            
@app.on_event('startup')
async def startup():
    asyncio.create_task(redis_listner())
    
@app.websocket("/wb/{username}")
async def websocker_endpoint(ws: WebSocket, username: str):
    await manager.connect(username, ws)
    pub = await get_redis()
    
    await pub.publish(CHANNEL, json.dumps({"type": "system", "text": f"{username} joined to chat"})) # type: ignore
    
    try: 
        while True:
            text = await ws.receive_text()
            payload = json.dumps({"type": 'message', "from": username, "text": text})
            await pub.publish(CHANNEL, payload) # type: ignore
            
    except WebSocketDisconnect:
        manager.disconnect(username)
        await pub.publish(CHANNEL, json.dumps({"type": 'system', "text": f"{username} покинул чат"})) # type: ignore
        
    finally:
        await pub.aclose()
        
app.mount("/", StaticFiles(directory="../frontend", html=True), name="frontend")
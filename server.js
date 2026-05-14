const WebSocket = require("ws");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 3000;

// HTTP server to serve static files
const httpServer = http.createServer((req, res) => {
  if (req.url === "/" || req.url === "/index.html") {
    const filePath = path.join(__dirname, "index.html");
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(data);
    });
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

// WebSocket server
const wss = new WebSocket.Server({ server: httpServer });

let clients = new Map(); // ws -> { id, username, color }
let messageHistory = [];
const MAX_HISTORY = 100;

const COLORS = [
  "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4",
  "#FFEAA7", "#DDA0DD", "#98D8C8", "#F7DC6F",
  "#BB8FCE", "#85C1E9", "#82E0AA", "#F0B27A",
];

let colorIndex = 0;
let clientIdCounter = 1;

function broadcast(data, excludeWs = null) {
  const message = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && client !== excludeWs) {
      client.send(message);
    }
  });
}

function getOnlineUsers() {
  return Array.from(clients.values()).map(({ id, username, color }) => ({
    id,
    username,
    color,
  }));
}

wss.on("connection", (ws) => {
  const clientId = clientIdCounter++;
  const color = COLORS[colorIndex % COLORS.length];
  colorIndex++;

  clients.set(ws, { id: clientId, username: null, color });

  // Send history and request username
  ws.send(
    JSON.stringify({
      type: "init",
      history: messageHistory,
      yourId: clientId,
      yourColor: color,
    })
  );

  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const client = clients.get(ws);
    if (!client) return;

    switch (data.type) {
      case "join": {
        const username = (data.username || "").trim().slice(0, 20);
        if (!username) return;

        client.username = username;

        // Notify everyone about new user
        const joinEvent = {
          type: "system",
          text: `${username} вошёл в чат`,
          timestamp: Date.now(),
        };
        messageHistory.push(joinEvent);
        if (messageHistory.length > MAX_HISTORY)
          messageHistory.shift();

        broadcast(joinEvent);
        broadcast({ type: "users", users: getOnlineUsers() });

        // Send updated users list to the new user too
        ws.send(JSON.stringify({ type: "users", users: getOnlineUsers() }));
        break;
      }

      case "message": {
        if (!client.username) return;
        const text = (data.text || "").trim().slice(0, 1000);
        if (!text) return;

        const msg = {
          type: "message",
          id: Date.now() + Math.random(),
          senderId: client.id,
          username: client.username,
          color: client.color,
          text,
          timestamp: Date.now(),
        };

        messageHistory.push(msg);
        if (messageHistory.length > MAX_HISTORY) messageHistory.shift();

        broadcast(msg);
        break;
      }

      case "typing": {
        if (!client.username) return;
        broadcast(
          {
            type: "typing",
            username: client.username,
            color: client.color,
            isTyping: !!data.isTyping,
          },
          ws
        );
        break;
      }
    }
  });

  ws.on("close", () => {
    const client = clients.get(ws);
    if (client && client.username) {
      const leaveEvent = {
        type: "system",
        text: `${client.username} покинул чат`,
        timestamp: Date.now(),
      };
      messageHistory.push(leaveEvent);
      if (messageHistory.length > MAX_HISTORY) messageHistory.shift();
      broadcast(leaveEvent);
    }
    clients.delete(ws);
    broadcast({ type: "users", users: getOnlineUsers() });
  });

  ws.on("error", () => {
    clients.delete(ws);
  });
});

httpServer.listen(PORT, () => {
  console.log(`✅ Сервер запущен: http://localhost:${PORT}`);
  console.log(`🔌 WebSocket готов на ws://localhost:${PORT}`);
});

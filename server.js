// Drerrie Shooter tunnel: lets players on strict networks (school wifi: only port 443 open) reach Unity Relay.
// The game connects to  wss://<this server>/t/<relay-host>/<relay-port>  and this server opens the real
// WebSocket to the relay and copies the bytes both ways. It only forwards to Unity Relay servers.
//
// Run locally:   node server.js            (PORT env var, default 8090)
// Deploy:        any host with WebSockets on https (e.g. Render free web service: start command "node server.js")
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = Number(process.env.PORT || 8090);
const ALLOWED = /^[a-z0-9.-]+\.relay\.lgp\.unity3d\.com$/i; // never an open proxy

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('drerrie tunnel ok\n'); // health check / wake-up
});
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

server.on('upgrade', (req, socket, head) => {
  const m = /^\/t\/([^/]+)\/(\d{2,5})\/?$/.exec(req.url || '');
  if (!m || !ALLOWED.test(m[1])) { socket.destroy(); return; }
  const target = `wss://${m[1]}:${m[2]}/`;
  wss.handleUpgrade(req, socket, head, (client) => {
    const relay = new WebSocket(target, { perMessageDeflate: false });
    const queue = [];
    relay.binaryType = 'nodebuffer';
    relay.on('open', () => { for (const q of queue) relay.send(q, { binary: true }); queue.length = 0; });
    client.on('message', (data) => {
      if (relay.readyState === WebSocket.OPEN) relay.send(data, { binary: true });
      else if (relay.readyState === WebSocket.CONNECTING && queue.length < 200) queue.push(data);
    });
    relay.on('message', (data) => { if (client.readyState === WebSocket.OPEN) client.send(data, { binary: true }); });
    const closeBoth = () => { try { client.close(); } catch {} try { relay.close(); } catch {} };
    client.on('close', closeBoth); relay.on('close', closeBoth);
    client.on('error', closeBoth); relay.on('error', closeBoth);
  });
});

server.listen(PORT, () => console.log('tunnel on port ' + PORT));

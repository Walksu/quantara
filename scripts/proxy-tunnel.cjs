const http = require('http');

const host = process.argv[2];
const port = process.argv[3];
const proxyPort = process.env.LOCAL_PROXY_PORT || 7897;

const req = http.request({
  host: '127.0.0.1',
  port: Number(proxyPort),
  method: 'CONNECT',
  path: `${host}:${port}`
});

req.on('connect', (res, socket) => {
  process.stdin.pipe(socket);
  socket.pipe(process.stdout);
  socket.on('end', () => process.exit(0));
  socket.on('error', () => process.exit(1));
});

req.on('error', (err) => {
  process.stderr.write(`[proxy-tunnel] Connect error: ${err.message}\n`);
  process.exit(1);
});

req.end();

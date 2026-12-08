const http = require('http');

const host = process.argv[2] || process.env.QUANTARA_SSH_HOST || 'example.com';
const port = process.argv[3] || 22;

const req = http.request({
  host: '127.0.0.1',
  port: 7897,
  method: 'CONNECT',
  path: `${host}:${port}`
});

req.on('connect', (res, socket, head) => {
  if (res.statusCode !== 200) {
    process.stderr.write(`Proxy CONNECT failed with status ${res.statusCode}\n`);
    process.exit(1);
  }
  if (head && head.length > 0) {
    process.stdout.write(head);
  }
  process.stdin.pipe(socket);
  socket.pipe(process.stdout);
});

req.on('error', (err) => {
  process.stderr.write(`Proxy error: ${err.message}\n`);
  process.exit(1);
});

req.end();

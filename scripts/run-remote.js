const { spawnSync } = require('child_process');

const cmd = process.argv.slice(2).join(' ');
const sshKey = process.env.QUANTARA_SSH_KEY;
const res = spawnSync('ssh', [
  ...(sshKey ? ['-i', sshKey] : []),
  '-p', process.env.QUANTARA_SSH_PORT || '2222',
  process.env.QUANTARA_SSH_TARGET || 'quantara',
  cmd
], { stdio: 'inherit' });

process.exit(res.status || 0);

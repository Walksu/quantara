const { spawnSync } = require('child_process');

const remoteCommand = process.argv.slice(2).join(' ');
if (!remoteCommand) {
  console.error('No command specified');
  process.exit(1);
}

const sshKey = process.env.QUANTARA_SSH_KEY;
const sshTarget = process.env.QUANTARA_SSH_TARGET || 'quantara';
const sshArgs = [
  ...(sshKey ? ['-i', sshKey] : []),
  '-p', process.env.QUANTARA_SSH_PORT || '2222',
  sshTarget,
  remoteCommand,
];

const res = spawnSync(
  'ssh',
  sshArgs,
  { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
);

if (res.stdout) process.stdout.write(res.stdout);
if (res.stderr) process.stderr.write(res.stderr);
process.exit(res.status || 0);

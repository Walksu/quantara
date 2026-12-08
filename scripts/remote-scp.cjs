const { execSync } = require('child_process');

const localPath = process.argv[2] || 'release.tar.gz';
const remotePath = process.argv[3] || (process.env.QUANTARA_SSH_TARGET ? `${process.env.QUANTARA_SSH_TARGET}:~/quantara/` : 'quantara:~/quantara/');
const sshKey = process.env.QUANTARA_SSH_KEY;
const sshPort = process.env.QUANTARA_SSH_PORT || '2222';
const keyArg = sshKey ? `-i "${sshKey}" ` : '';

try {
  console.log(`Uploading ${localPath} to ${remotePath}...`);
  const output = execSync(
    `scp ${keyArg}-P ${sshPort} "${localPath}" ${remotePath}`,
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
  );
  console.log('Upload complete!');
  if (output) console.log(output);
} catch (err) {
  if (err.stdout) console.log(err.stdout);
  if (err.stderr) console.error(err.stderr);
  process.exit(err.status || 1);
}

import os
import subprocess
import sys

def main():
    if len(sys.argv) < 2:
        print("Usage: python run_ssh.py <command|sql> [arg]")
        sys.exit(1)

    ssh_target = os.environ.get("QUANTARA_SSH_TARGET", "quantara")
    ssh_port = os.environ.get("QUANTARA_SSH_PORT", "2222")
    ssh_key = os.environ.get("QUANTARA_SSH_KEY")
    base_cmd = ["ssh"]
    if ssh_key:
        base_cmd.extend(["-i", ssh_key])
    base_cmd.extend(["-p", ssh_port, ssh_target])

    mode = sys.argv[1]
    if mode == "sql":
        sql_query = sys.argv[2]
        # Run psql via stdin
        cmd = base_cmd + ['docker exec -i aihot-db-1 psql -U aihot -d aihot']
        res = subprocess.run(cmd, input=sql_query, capture_output=True, text=True, encoding='utf-8')
    else:
        cmd_str = sys.argv[1]
        cmd = base_cmd + [cmd_str]
        res = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8')

    if res.stdout:
        print(res.stdout, end="")
    if res.stderr:
        print(res.stderr, file=sys.stderr, end="")
    sys.exit(res.returncode)

if __name__ == '__main__':
    main()

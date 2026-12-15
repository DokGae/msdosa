"""Interactive first-time provisioning only. No passwords in argv, files or stdout."""
import getpass
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.request


def main():
    if not sys.stdin.isatty():
        sys.exit('직접 터미널에서 실행해 주세요.')
    root = Path(__file__).resolve().parents[1]
    config = root / 'wrangler.remote.jsonc'
    if not config.is_file():
        sys.exit('이 Mac의 검증된 원격 설정 파일이 필요합니다.')
    options = json.loads(config.read_text())
    if options['name'] != 'msdosa' or not options.get('account_id'):
        sys.exit('원격 대상 설정을 확인하세요.')
    cli = [str(root / 'node_modules/.bin/wrangler')]
    who = json.loads(subprocess.check_output(cli + ['whoami', '--json'], cwd=root))
    if not who.get('loggedIn') or options['account_id'] not in [a['id'] for a in who['accounts']]:
        sys.exit('대상 계정으로 Wrangler에 로그인하세요.')
    endpoint = 'https://msdosa.nanagame2.workers.dev/api/session'
    def ready():
        req = urllib.request.Request(endpoint, headers={'User-Agent': 'msdosa-owner-setup/1.0'})
        with urllib.request.urlopen(req, timeout=12) as response:
            status = json.load(response)
            if response.url != endpoint or status.get('storage') != 'r2':
                sys.exit('대상 Worker가 일치하지 않습니다.')
            return status['ready']
    if ready():
        sys.exit('기존 관리자 설정을 덮어쓰지 않습니다.')
    user = input('새 운영 아이디 (영문·숫자·점·밑줄·하이픈 3~64자) ').strip()
    if not re.fullmatch(r'[A-Za-z0-9_.-]{3,64}',user):
        sys.exit('아이디 형식을 확인하세요.')
    password = getpass.getpass('새 운영 비밀번호 (6~128자) ')
    if not 6 <= len(password) <= 128:
        sys.exit('비밀번호를 6~128자로 입력하세요.')
    if password != getpass.getpass('비밀번호 확인 '):
        sys.exit('비밀번호가 일치하지 않습니다.')
    if input('msdosa Worker에 관리자 설정을 적용하려면 YES 입력 ') != 'YES':
        sys.exit('취소했습니다.')
    if ready():
        sys.exit('관리자가 이미 설정되었습니다.')
    verifier = user + ':' + hashlib.sha256(password.encode()).hexdigest()
    result = subprocess.run(cli + ['secret','put','MSD_OWNER','--config',str(config)],
                            cwd=root, input=verifier.encode(), capture_output=True)
    if result.returncode:
        sys.exit('설정하지 못했습니다. Wrangler 로그인과 대상 상태를 확인하세요.')
    print('관리자 설정을 전송했습니다. 전파 후 /admin 에서 로그인하세요.')


if __name__ == '__main__':
    main()

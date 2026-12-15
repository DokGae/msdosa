"""Loopback-only preview. Account creation is available only from the local terminal."""
import base64, collections, getpass, hashlib, hmac, json, mimetypes, os, re
import secrets, sqlite3, sys, threading, time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
DATA = Path.home() / 'Library/Application Support/MisingDosaPreview'
PORT = 48731
TTL = 4 * 3600
sessions = {}
attempts = collections.deque()
lock = threading.Lock()


def connect():
    return sqlite3.connect(DATA / 'shop.sqlite3', timeout=10)


def init():
    os.umask(0o077)
    DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
    with connect() as db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY CHECK(id=1), salt BLOB, digest BLOB);
        CREATE TABLE IF NOT EXISTS owner_login (id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS contact (id INTEGER PRIMARY KEY CHECK(id=1), url TEXT NOT NULL);
        INSERT OR IGNORE INTO contact VALUES(1,'');
        CREATE TABLE IF NOT EXISTS catalog (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER, data TEXT);
        INSERT OR IGNORE INTO catalog VALUES(1,0,'{}');
        CREATE TABLE IF NOT EXISTS media (path TEXT PRIMARY KEY, image BLOB);
        ''')


def digest(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600000)


def setup(change=False):
    if not sys.stdin.isatty():
        sys.exit('터미널에서 직접 실행하세요.')
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        existing=db.execute('SELECT salt,digest FROM owner').fetchone()
        if change:
            if not existing or not hmac.compare_digest(digest(getpass.getpass('현재 비밀번호 '),existing[0]),existing[1]):
                sys.exit('관리자 정보를 확인하세요.')
        elif existing:
            sys.exit('이미 관리자가 설정되어 있습니다.')
        if not existing:
            username=input('관리자 아이디 ').strip()
            if not 1 <= len(username) <= 64:
                sys.exit('아이디는 1~64자로 입력하세요.')
            db.execute('INSERT INTO owner_login VALUES (1,?)',(username,))
        pw = getpass.getpass('새 관리자 비밀번호 (12~256자) ')
        if not 12 <= len(pw) <= 256 or not pw.strip() or pw != getpass.getpass('비밀번호 확인 '):
            sys.exit('길이나 일치 여부를 확인한 후 다시 실행하세요.')
        salt = secrets.token_bytes(32)
        db.execute('INSERT OR REPLACE INTO owner VALUES (1,?,?)', (salt, digest(pw,salt)))
    print('관리자 설정이 완료되었습니다. /admin 에서 로그인하세요.')


class Problem(Exception):
    pass


def require(ok, status=400, message='입력 자료를 확인해 주세요.'):
    if not ok:
        raise Problem(status, message)


def save_catalog(db, body, importing):
    db.execute('BEGIN IMMEDIATE')
    version = db.execute('SELECT version FROM catalog').fetchone()[0]
    require(body.get('version') == version and (not importing or version == 0), 409,
            '저장된 자료가 변경되었습니다. 새로고침 후 다시 확인해 주세요.')
    brands, items = body['brands'], body['items']
    require(isinstance(brands,list) and isinstance(items,list))
    keys, ids, media = set(), set(), set()
    for b in brands:
        key = b['id']
        require(isinstance(key,str) and re.fullmatch('[A-Za-z0-9-]{1,80}',key) and key not in keys)
        require(isinstance(b['name'],str) and 0 < len(b['name'].strip()) <= 60)
        keys.add(key)
    for x in items:
        require(type(x['id']) is int and 0 <= x['id'] < 2**53 and x['id'] not in ids)
        ids.add(x['id'])
        require(type(x['price']) is int and 0 < x['price'] < 2**53)
        require(all(isinstance(x[k],str) for k in ('name','note')))
        require(all(type(x.get(k,False)) is bool for k in ('sold','certified')))
        require(isinstance(x['brandIds'],list) and set(x['brandIds']) <= keys)
        require(isinstance(x['pics'],list) and x['pics'])
        for i, src in enumerate(x['pics']):
            require(isinstance(src,str))
            if src.startswith('data:image/webp;base64,'):
                image = base64.b64decode(src.split(',',1)[1],validate=True)
                require(image[:4]==b'RIFF' and image[8:12]==b'WEBP')
                src = '/media/' + hashlib.sha256(image).hexdigest() + '.webp'
                db.execute('INSERT OR IGNORE INTO media VALUES (?,?)',(src,image))
                x['pics'][i] = src
            if re.fullmatch('/media/[a-f0-9]{64}\.webp',src):
                require(db.execute('SELECT 1 FROM media WHERE path=?',(src,)).fetchone())
                media.add(src)
            else:
                require(re.fullmatch(r'photos/\d+-\d+\.jpg',src) and (ROOT/src).is_file())
    for (path,) in db.execute('SELECT path FROM media').fetchall():
        if path not in media:
            db.execute('DELETE FROM media WHERE path=?',(path,))
    result = dict(items=items, brands=brands)
    db.execute('UPDATE catalog SET version=?,data=? WHERE id=1',(version+1,json.dumps(result,ensure_ascii=False)))
    return dict(version=version+1,**result)


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def respond(self, data, status=200, mime='application/json', cookie=None):
        if not isinstance(data,bytes):
            data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store' if mime.startswith(('application/json','text/html','image/webp')) else 'no-cache')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
        if cookie:
            self.send_header('Set-Cookie',cookie)
        self.end_headers()
        if self.command!='HEAD':
            self.wfile.write(data)

    def route(self):
        host = '127.0.0.1:'+str(self.server.server_port)
        require(self.client_address[0]=='127.0.0.1' and self.headers.get('Host')==host and not any(self.headers.get(h) for h in ('Forwarded','X-Forwarded-For','X-Forwarded-Host')),403,'로컬 주소를 확인하세요.')
        path = urlsplit(self.path).path
        cookie = SimpleCookie(self.headers.get('Cookie','')).get('mising_session')
        sid = cookie.value if cookie else ''
        now = time.monotonic()
        with lock:
            for key in list(sessions):
                if sessions[key][0]<=now:
                    del sessions[key]
            session = sessions.get(sid)
        if session:
            with connect() as db:
                salt=db.execute('SELECT salt FROM owner').fetchone()
            if not salt or session[2]!=salt[0]:
                session=None
        if self.command!='POST':
            if path=='/api/session':
                with connect() as db:
                    ready=bool(db.execute('SELECT 1 FROM owner').fetchone())
                return self.respond(dict(ready=ready,csrf=session[1] if session else None))
            if path=='/api/contact':
                with connect() as db:
                    url=db.execute('SELECT url FROM contact').fetchone()[0]
                return self.respond(dict(url=url))
            if path=='/api/catalog':
                with connect() as db:
                    version,data=db.execute('SELECT version,data FROM catalog').fetchone()
                return self.respond(dict(version=version,**json.loads(data)))
            if path.startswith('/media/'):
                with connect() as db:
                    row=db.execute('SELECT image FROM media WHERE path=?',(path,)).fetchone()
                require(row,404,'사진 없음')
                return self.respond(row[0],mime='image/webp')
            if path in ('/','/admin','/index.html'):
                path='/index.html'
            allowed=path in ('/index.html','/style.css','/admin.css','/brands.js','/admin.js','/app.js','/store.js')
            allowed=allowed or re.fullmatch(r'/(?:fonts|brand|banners|photos)/[\w/-]+(?:\.[\w-]+)*\.(?:css|woff2|png|jpg|webp)',path)
            file=(ROOT/path.lstrip('/')).resolve()
            require(allowed and ROOT in file.parents and file.is_file(),404,'파일 없음')
            return self.respond(file.read_bytes(),mime=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        require(self.headers.get('Origin')=='http://'+host and self.headers.get('Content-Type')=='application/json',403,'잘못된 요청입니다.')
        if path!='/api/login':
            require(session,401,'다시 로그인해 주세요.')
            require(hmac.compare_digest(self.headers.get('X-CSRF-Token',''),session[1]),403,'새로고침 후 다시 시도해 주세요.')
        size=int(self.headers.get('Content-Length','0'))
        require(0<size<=(4096 if path=='/api/login' else 128*1024*1024),413,'한 번에 저장할 수 있는 용량을 초과했습니다.')
        body=json.loads(self.rfile.read(size))
        require(isinstance(body,dict))
        attrs='; Path=/api; HttpOnly; SameSite=Strict'
        if path=='/api/login':
            with lock:
                while attempts and attempts[0]<now-300:
                    attempts.popleft()
                require(len(attempts)<5,429,'로그인 시도가 많습니다. 5분 후 다시 시도하세요.')
                attempts.append(now)
            with connect() as db:
                row=db.execute('SELECT salt,digest,username FROM owner JOIN owner_login USING(id)').fetchone()
            require(row,403,'터미널에서 초기 설정을 완료하세요.')
            pw=body.get('password')
            require(body.get('username')==row[2] and isinstance(pw,str) and hmac.compare_digest(digest(pw,row[0]),row[1]),401,'아이디와 비밀번호를 확인하세요.')
            token,csrf=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
            with lock:
                attempts.clear()
                sessions.pop(sid,None)
                sessions[token]=(now+TTL,csrf,row[0])
            return self.respond(dict(csrf=csrf),cookie='mising_session='+token+attrs)
        if path=='/api/logout':
            with lock:
                sessions.pop(sid,None)
            return self.respond({},cookie='mising_session=; Max-Age=0'+attrs)
        if path=='/api/contact':
            url=body.get('url')
            require(isinstance(url,str) and len(url)<=512 and
                    (not url or re.fullmatch(r'https://open[.]kakao[.]com/o/[A-Za-z0-9_-]+/?(?:[?][A-Za-z0-9&=_%.+-]+)?',url)),
                    400,'카카오톡 오픈채팅 초대 주소를 확인해 주세요.')
            with connect() as db:
                updated=db.execute('UPDATE contact SET url=? WHERE id=1 AND url=?',(url,body.get('original')))
                require(updated.rowcount==1,409,'다른 창에서 주소가 변경되었습니다. 창을 닫고 다시 확인해 주세요.')
            return self.respond(dict(url=url))
        require(path in ('/api/catalog','/api/import'),404,'경로 없음')
        with lock:
            require(sid in sessions and sessions[sid][0]>time.monotonic(),401,'다시 로그인해 주세요.')
            with connect() as db:
                result=save_catalog(db,body,path=='/api/import')
        self.respond(result)

    def handle_request(self):
        self.connection.settimeout(30)
        try:
            self.route()
        except Problem as e:
            self.respond(dict(error=e.args[1]),e.args[0])
        except (ValueError,TypeError,KeyError,RecursionError):
            self.respond(dict(error='잘못된 자료입니다.'),400)
        except (sqlite3.Error,OSError):
            self.respond(dict(error='저장소에 접근할 수 없습니다.'),500)

    do_GET=do_HEAD=do_POST=handle_request


class Preview(ThreadingHTTPServer):
    request_queue_size=64


if __name__=='__main__':
    init()
    if sys.argv[1:] in (['setup'],['passwd']):
        setup(sys.argv[1]=='passwd')
    elif not sys.argv[1:]:
        Preview(('127.0.0.1',PORT),Handler).serve_forever()
    else:
        sys.exit('python3 server.py [setup|passwd]')

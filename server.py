"""KATC FAD website — Python 3 standard library, SQLite."""
import argparse, getpass, re, hashlib, hmac, json, mimetypes, os, secrets, sqlite3, time, threading
from datetime import date
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parent
VOLUME=os.environ.get('RAILWAY_VOLUME_MOUNT_PATH')
DB=Path(os.environ.get('FAD_DB',str(Path(VOLUME)/'fad.sqlite3' if VOLUME else ROOT/'fad.sqlite3')))
SECURE=os.environ.get('FAD_SECURE_COOKIE','0')=='1'
LEAD_ROLES=('외무부장','외무차장','외무비서관')
FIELDS={'public_leadership':'name','allies':'code name relation status date discord group agreement tours notes','agreements':'title name url discord group note','hall':'role name term note','gallery':'title date url note','history':'title date url note','tours':'title date status note'}
REQUIRED={'public_leadership':(),'allies':('code','name','relation','status'),'agreements':('title','name','url'),'hall':('role','name'),'gallery':('title','url'),'history':('title',),'tours':('title',)}
FILES={'/':ROOT/'index.html','/index.html':ROOT/'index.html','/style.css':ROOT/'static/style.css','/app.js':ROOT/'static/app.js','/i18n.js':ROOT/'static/i18n.js','/logo.png':ROOT/'static/logo.png','/diplomacy-network.svg':ROOT/'static/diplomacy-network.svg','/diplomacy-conference.svg':ROOT/'static/diplomacy-conference.svg','/diplomacy-agreements.svg':ROOT/'static/diplomacy-agreements.svg'}
LOCK=threading.Lock(); ATTEMPTS={}
def connect():
    c=sqlite3.connect(DB,timeout=10);c.row_factory=sqlite3.Row;return c
def init():
    if os.environ.get('RAILWAY_ENVIRONMENT') and not VOLUME:
        raise RuntimeError('Attach a Railway Volume before starting (mount /data).')
    DB.parent.mkdir(parents=True,exist_ok=True)
    with connect() as c:
        c.executescript('CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL); CREATE TABLE IF NOT EXISTS content(id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT NOT NULL, csrf TEXT NOT NULL, expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, timestamp TEXT DEFAULT CURRENT_TIMESTAMP, username TEXT, action TEXT);')
        if 'enabled' not in {r['name'] for r in c.execute('PRAGMA table_info(users)')}:c.execute('ALTER TABLE users ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1')
        c.execute('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        data=json.loads((ROOT/'seed.json').read_text());data['version']=1;c.execute('INSERT OR IGNORE INTO content VALUES(1,?)',(json.dumps(data,ensure_ascii=False),))
        c.execute('BEGIN IMMEDIATE') if not c.in_transaction else None
        current=get_data(c)
        if 'public_leadership' not in current:
            legacy=current.get('leaders',[])
            existing={r.get('role'):r.get('name') for r in legacy if isinstance(r,dict) and r.get('role') in LEAD_ROLES and isinstance(r.get('name'),str)} if isinstance(legacy,list) else {}
            current['public_leadership']=[{'role':r['role'],'name':existing.get(r['role'],r['name'])[:80]} for r in data['public_leadership']]
            current['version']=current.get('version',1)+1
            c.execute('UPDATE content SET json=? WHERE id=1',(json.dumps(current,ensure_ascii=False),))
        # One-time diplomatic roster correction. Never overwrite existing edits to FAF/SBA.
        if not c.execute("SELECT 1 FROM settings WHERE key='diplomatic_roster_20261130_v1'").fetchone():
            current=get_data(c)
            rows=current.get('allies',[])
            corrected=[r for r in rows if str(r.get('code','')).strip().casefold()!='sanmac' and str(r.get('name','')).strip().casefold()!='mountain troops']
            for entry in data['allies']:
                if entry['code'] not in ('FAF','SBA'):continue
                if not any(str(r.get('code','')).strip().casefold()==entry['code'].casefold() or str(r.get('name','')).strip().casefold()==entry['name'].casefold() for r in corrected):
                    corrected.append(entry.copy())
            changed=corrected!=rows
            current['allies']=corrected
            for agreement in current.get('agreements',[]):
                if agreement.get('title')=='KATC × SBA' and agreement.get('note')=='현황표 미등재 · 현재 관계 미확인':
                    agreement['note']='공개 협정문';changed=True
            if changed:
                current['version']=current.get('version',1)+1
                current['updated']=date.today().isoformat()
                c.execute('UPDATE content SET json=? WHERE id=1',(json.dumps(current,ensure_ascii=False),))
                c.execute("INSERT INTO audit(username,action) VALUES('system','one-time diplomatic roster correction: SANMAC removed; FAF/SBA added if missing')")
            c.execute("INSERT INTO settings VALUES('diplomatic_roster_20261130_v1','1')")
def digest(pw,salt):return hashlib.pbkdf2_hmac('sha256',pw.encode(),bytes.fromhex(salt),600000).hex()
def provision_admins():
    # One-time bootstrap; existing accounts are never synchronized from environment.
    with connect() as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute("SELECT 1 FROM settings WHERE key='account_bootstrap_v2'").fetchone():return
        pw=os.environ.get('FAD_ADMIN_PASSWORD','')
        if not 10<=len(pw)<=512:raise RuntimeError('Set FAD_ADMIN_PASSWORD (10–512 characters) for initial admin setup.')
        salt=secrets.token_hex(24)
        c.execute("UPDATE users SET enabled=0")
        c.execute('DELETE FROM sessions')
        c.execute("INSERT INTO users(username,salt,hash,enabled) VALUES('admin',?,?,1) ON CONFLICT(username) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,enabled=1",(salt,digest(pw,salt)))
        c.execute("INSERT INTO settings VALUES('account_bootstrap_v2','1')")
        c.execute("INSERT INTO audit(username,action) VALUES('admin','initial account bootstrap; legacy accounts disabled')")
    print('Initial administrator provisioned.',flush=True)
def get_data(c):return json.loads(c.execute('SELECT json FROM content WHERE id=1').fetchone()[0])
def public_data(data):
    return {k:v for k,v in data.items() if k in ('allies','agreements','hall','gallery','history','tours','updated','version')} | {'public_leadership':[{'role':role,'name':next((str(r.get('name',''))[:80] for r in data.get('public_leadership',[]) if isinstance(r,dict) and r.get('role')==role),'')} for role in LEAD_ROLES]}
def account_list(c):
    return {'accounts':[{'username':r['username'],'enabled':bool(r['enabled']),'role':'owner' if r['username']=='admin' else 'editor'} for r in c.execute("SELECT username,enabled FROM users ORDER BY username<>'admin',username")]}
def valid_name(name):return isinstance(name,str) and re.fullmatch(r'[A-Za-z0-9_.-]{3,80}',name) is not None and name.casefold()!='admin'
def valid_pw(pw):return isinstance(pw,str) and 12<=len(pw)<=512
class Handler(BaseHTTPRequestHandler):
    def send(self,status,payload,ctype='application/json; charset=utf-8',cookie=None):
        raw=json.dumps(payload,ensure_ascii=False).encode() if isinstance(payload,dict) else payload
        self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY');self.send_header('Referrer-Policy','no-referrer');self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' https:; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        if cookie:self.send_header('Set-Cookie',cookie)
        self.end_headers();self.wfile.write(raw)
    def fail(self,status,msg):self.send(status,{'error':msg})
    def token(self):
        try:return SimpleCookie(self.headers.get('Cookie','')).get('fad_session').value
        except:return ''
    def session(self,c):
        token=hashlib.sha256(self.token().encode()).hexdigest();return c.execute('SELECT sessions.* FROM sessions JOIN users USING(username) WHERE token=? AND expires>? AND users.enabled=1',(token,int(time.time()))).fetchone()
    def cookie(self,token,maxage):return f'fad_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={maxage}'+('; Secure' if SECURE else '')
    def do_GET(self):
        p=urlsplit(self.path).path
        if p=='/health':self.send(200,{'ok':True});return
        if p in FILES:
            f=FILES[p];typ=mimetypes.guess_type(f)[0] or 'application/octet-stream';self.send(200,f.read_bytes(),typ+('; charset=utf-8' if typ.startswith('text/') or typ=='application/javascript' else ''));return
        with connect() as c:
            if p=='/api/data':self.send(200,public_data(get_data(c)));return
            if p=='/api/session':
                s=self.session(c);self.send(200,{'user':s['username'],'csrf':s['csrf'],'owner':s['username']=='admin'} if s else {'user':None});return
            if p=='/api/accounts':
                s=self.session(c)
                if not s or s['username']!='admin':return self.fail(403,'최고관리자 권한이 필요합니다.')
                self.send(200,account_list(c));return
        self.fail(404,'페이지를 찾을 수 없습니다.')
    def do_POST(self):
        p=urlsplit(self.path).path
        if self.headers.get('X-FAD-Request')!='1' or not self.headers.get('Content-Type','').startswith('application/json'):return self.fail(403,'허용되지 않은 요청입니다.')
        try:
            n=int(self.headers.get('Content-Length','0'))
            if n<1 or n>65536:raise ValueError()
            body=json.loads(self.rfile.read(n));assert isinstance(body,dict)
        except Exception:return self.fail(400,'잘못된 요청입니다.')
        with connect() as c:
            if p=='/api/login':
                name=str(body.get('username',''))[:80];ip=self.client_address[0];now=time.time()
                with LOCK:
                    for key in list(ATTEMPTS):
                        ATTEMPTS[key]=[t for t in ATTEMPTS[key] if now-t<600]
                        if not ATTEMPTS[key]:del ATTEMPTS[key]
                    keys=[('ip',ip),('name',name.casefold())]
                    if len(ATTEMPTS)>10000 or any(len(ATTEMPTS.get(key,[]))>=limit for key,limit in zip(keys,(60,8))):return self.fail(429,'로그인 시도 횟수를 초과했습니다. 잠시 후 다시 시도하세요.')
                    for key in keys:ATTEMPTS.setdefault(key,[]).append(now)
                pw=str(body.get('password',''))[:512];u=c.execute('SELECT * FROM users WHERE username=?',(name,)).fetchone();salt=u['salt'] if u else '00'*24;valid=hmac.compare_digest(digest(pw,salt),u['hash'] if u else '0'*64)
                if not u or not u['enabled'] or not valid:return self.fail(401,'아이디 또는 비밀번호가 올바르지 않습니다.')
                token=secrets.token_urlsafe(32);csrf=secrets.token_urlsafe(32);c.execute('DELETE FROM sessions WHERE expires<=?',(int(now),));c.execute('INSERT INTO sessions VALUES(?,?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),name,csrf,int(now)+28800));c.commit();self.send(200,{'user':name,'csrf':csrf,'owner':name=='admin'},cookie=self.cookie(token,28800));return
            s=self.session(c)
            if not s or not hmac.compare_digest(self.headers.get('X-CSRF-Token',''),s['csrf']):return self.fail(403,'관리자 인증이 필요합니다.')
            if p=='/api/logout':
                c.execute('DELETE FROM sessions WHERE token=?',(s['token'],));c.commit();self.send(200,{'ok':True},cookie=self.cookie('',0));return
            if p in ('/api/accounts','/api/password'):
                c.execute('BEGIN IMMEDIATE')
                s=self.session(c)
                if not s or not hmac.compare_digest(self.headers.get('X-CSRF-Token',''),s['csrf']):return self.fail(403,'관리자 인증이 필요합니다.')
                if p=='/api/password':
                    name=s['username'];pw=body.get('password');old=body.get('current')
                    if not valid_pw(pw):return self.fail(400,'새 비밀번호는 12~512자여야 합니다.')
                    u=c.execute('SELECT * FROM users WHERE username=?',(name,)).fetchone()
                    if not isinstance(old,str) or len(old)>512 or not hmac.compare_digest(digest(old,u['salt']),u['hash']):return self.fail(400,'현재 비밀번호가 올바르지 않습니다.')
                    salt=secrets.token_hex(24);c.execute('UPDATE users SET salt=?,hash=? WHERE username=?',(salt,digest(pw,salt),name));c.execute('DELETE FROM sessions WHERE username=?',(name,));c.execute('INSERT INTO audit(username,action) VALUES(?,?)',(name,'change own password'));c.commit();self.send(200,{'ok':True},cookie=self.cookie('',0));return
                if s['username']!='admin':return self.fail(403,'최고관리자 권한이 필요합니다.')
                name=body.get('username');action=body.get('action');pw=body.get('password')
                if not valid_name(name):return self.fail(400,'아이디는 영문, 숫자, 점, 밑줄, 하이픈 3~80자만 사용할 수 있으며 admin은 예약되어 있습니다.')
                u=c.execute('SELECT * FROM users WHERE username=? COLLATE NOCASE',(name,)).fetchone()
                if action=='create':
                    if u:return self.fail(409,'이미 존재하는 아이디입니다.')
                    if not valid_pw(pw):return self.fail(400,'새 비밀번호는 12~512자여야 합니다.')
                    salt=secrets.token_hex(24);c.execute('INSERT INTO users(username,salt,hash,enabled) VALUES(?,?,?,1)',(name,salt,digest(pw,salt)))
                elif action in ('reset','disable','enable','delete'):
                    if not u:return self.fail(404,'계정을 찾을 수 없습니다.')
                    name=u['username']
                    if action=='reset':
                        if not valid_pw(pw):return self.fail(400,'새 비밀번호는 12~512자여야 합니다.')
                        salt=secrets.token_hex(24);c.execute('UPDATE users SET salt=?,hash=? WHERE username=?',(salt,digest(pw,salt),name))
                    elif action=='delete':c.execute('DELETE FROM users WHERE username=?',(name,))
                    else:c.execute('UPDATE users SET enabled=? WHERE username=?',(int(action=='enable'),name))
                    c.execute('DELETE FROM sessions WHERE username=?',(name,))
                else:return self.fail(400,'잘못된 요청입니다.')
                c.execute('INSERT INTO audit(username,action) VALUES(?,?)',(s['username'],f'account {action}: {name}'));c.commit();self.send(200,account_list(c));return
            if p!='/api/record':return self.fail(404,'잘못된 경로입니다.')
            typ=body.get('type');i=body.get('index');rec=body.get('record')
            if not isinstance(typ,str) or typ not in FIELDS or type(i) is not int:return self.fail(400,'잘못된 항목입니다.')
            c.execute('BEGIN IMMEDIATE');s=self.session(c)
            if not s or not hmac.compare_digest(self.headers.get('X-CSRF-Token',''),s['csrf']):return self.fail(403,'관리자 인증이 필요합니다.')
            d=get_data(c);rows=d[typ]
            if body.get('version')!=d['version']:return self.fail(409,'다른 관리자가 수정했습니다. 페이지를 새로고침하세요.')
            if typ=='public_leadership' and (i not in range(len(LEAD_ROLES)) or rec is None):return self.fail(400,'잘못된 기록 번호입니다.')
            if i<-1 or i>=len(rows) or (rec is None and i<0):return self.fail(400,'잘못된 기록 번호입니다.')
            if rec is None:rows.pop(i);action='delete'
            else:
                if not isinstance(rec,dict):return self.fail(400,'잘못된 기록입니다.')
                out={k:str(rec.get(k,'')).strip()[:3000] for k in FIELDS[typ].split()}
                if typ=='public_leadership':out={'role':LEAD_ROLES[i],'name':out['name'][:80]}
                if any(not out[k] for k in REQUIRED[typ]):return self.fail(400,'필수 항목을 입력하세요.')
                for k in ('url','discord','group','agreement'):
                    if out.get(k):
                        try:u=urlsplit(out[k]);assert u.scheme=='https' and u.hostname and not u.username and not u.password
                        except:return self.fail(400,'링크는 유효한 HTTPS URL이어야 합니다.')
                if typ=='allies' and out['tours'] and not out['tours'].isdigit():return self.fail(400,'투어 횟수는 0 이상의 정수여야 합니다.')
                if i==-1:rows.append(out);action='add'
                else:rows[i]=out;action='update'
            d['version']+=1;d['updated']=date.today().isoformat();c.execute('UPDATE content SET json=? WHERE id=1',(json.dumps(d,ensure_ascii=False),));c.execute('INSERT INTO audit(username,action) VALUES(?,?)',(s['username'],f'{action} {typ} index={i}'));c.commit();self.send(200,public_data(d))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--host',default='127.0.0.1');p.add_argument('--port',type=int,default=8000);a=p.parse_args();init();provision_admins()
    print(f'KATC FAD: http://{a.host}:{a.port}');ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()

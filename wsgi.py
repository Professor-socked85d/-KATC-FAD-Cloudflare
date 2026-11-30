"""WSGI entry point for Gunicorn; reuse existing site API and auth logic."""
from http import HTTPStatus
from email.message import Message
import json
from server import Handler, init, provision_admins

init()
provision_admins()

class Request(Handler):
    def send(self,status,payload,ctype='application/json; charset=utf-8',cookie=None):
        raw=json.dumps(payload,ensure_ascii=False).encode() if isinstance(payload,dict) else payload
        headers=[('Content-Type',ctype),('Content-Length',str(len(raw))),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('X-Frame-Options','DENY'),('Referrer-Policy','no-referrer'),('Content-Security-Policy',"default-src 'self'; img-src 'self' https:; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")]
        if cookie:headers.append(('Set-Cookie',cookie))
        self.response=(f'{status} {HTTPStatus(status).phrase}',headers,raw)

def application(environ,start_response):
    r=Request.__new__(Request)
    r.path=environ.get('PATH_INFO','/')
    r.client_address=(environ.get('REMOTE_ADDR','unknown'),0)
    r.headers=Message()
    for key,value in environ.items():
        if key.startswith('HTTP_'):r.headers[key[5:].replace('_','-')]=value
    for key in ('CONTENT_LENGTH','CONTENT_TYPE'):
        if environ.get(key):r.headers[key.replace('_','-')]=environ[key]
    r.rfile=environ['wsgi.input']
    method=environ.get('REQUEST_METHOD')
    if method in ('GET','HEAD'):r.do_GET()
    elif method=='POST':r.do_POST()
    else:r.fail(405,'허용되지 않은 요청입니다.')
    status,headers,raw=r.response
    start_response(status,headers)
    return [b'' if method=='HEAD' else raw]

"""Run the shipped Caddy and Node stack with throwaway volumes and local TLS."""
from contextlib import contextmanager
from http.client import HTTPSConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import ssl
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
import time
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[2]


class Parent(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b"""<!doctype html><style>body{margin:0}iframe{width:100vw;height:100vh;border:0}</style>
            <iframe name="game"></iframe>
            <script>document.querySelector('iframe').src = decodeURIComponent(location.search.slice(1))</script>""")

    def log_message(self, *args):
        pass


@contextmanager
def parent_site():
    with TemporaryDirectory() as tmp, ThreadingHTTPServer(('127.0.0.1', 0), Parent) as server:
        cert = Path(tmp) / 'cert.pem'
        key = Path(tmp) / 'key.pem'
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
                        '-nodes', '-subj', '/CN=localhost', '-days', '1', '-keyout', key, '-out', cert,
                        '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost'], check=True)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert, key)
        server.socket = tls.wrap_socket(server.socket, server_side=True)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'https://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


class Deployment:
    def __init__(self, parent):
        self.project = 'br-portal-' + uuid4().hex[:12]
        self.parent = parent

    def compose(self, *args, data=None):
        # Neither a local .env nor the caller's Compose project selects the database.
        env = dict(os.environ, DATA_VOLUME=self.project + '-sqlite', DOMAIN='localhost',
                   HTTP_BIND='127.0.0.1:0', HTTPS_BIND='127.0.0.1:0',
                   CRAZYGAMES_FRAME_ANCESTORS=self.parent)
        return subprocess.check_output(['docker', 'compose', '--env-file', '/dev/null',
                                        '-f', 'docker-compose.yml', '-p', self.project, *args],
                                       env=env, input=data, cwd=ROOT)

    def start(self, backup=None):
        self.compose('build', 'game')
        if backup:
            self.compose('run', '--rm', '-T', '--no-deps', 'game',
                         'tar', '-C', '/app/data', '-xzf', '-', data=backup)
        self.compose('up', '-d', '--wait', '--wait-timeout', '90')
        self.port = int(self.compose('port', 'caddy', '443').split(b':')[-1])
        self.origin = f'https://localhost:{self.port}'
        self.wait_for_health()

    def check_headers(self):
        with TemporaryDirectory() as tmp:
            ca = Path(tmp) / 'root.crt'
            ca.write_bytes(self.ca)
            subprocess.run(['node', 'scripts/check-portal.mjs', self.origin], check=True, cwd=ROOT,
                           env=dict(os.environ, NODE_EXTRA_CA_CERTS=str(ca),
                                    CRAZYGAMES_FRAME_ANCESTORS=self.parent))

    def request(self, path, method='GET', body=None, key=None):
        headers = {}
        if key:
            headers['Authorization'] = 'Bearer ' + key
        if body is not None:
            headers['Content-Type'] = 'application/json'
            body = json.dumps(body)
        conn = HTTPSConnection('localhost', self.port, context=self.tls, timeout=5)
        try:
            conn.request(method, path, body, headers)
            response = conn.getresponse()
            return response.status, response.headers, response.read()
        finally:
            conn.close()

    def wait_for_health(self):
        for attempt in range(60):
            try:
                self.ca = self.compose('exec', '-T', 'caddy', 'cat', '/data/caddy/pki/authorities/local/root.crt')
                self.tls = ssl.create_default_context(cadata=self.ca.decode())
                status, _, data = self.request('/health')
                if status == 200 and json.loads(data) == {'ok': True}:
                    return
            except (OSError, subprocess.CalledProcessError):
                if attempt == 59:
                    raise
            time.sleep(.5)
        raise AssertionError('TLS health check failed')

    def backup_and_restart(self):
        self.compose('stop', 'game')
        archive = self.compose('run', '--rm', '-T', '--no-deps', 'game',
                               'tar', '-C', '/app/data', '-czf', '-', '.')
        assert archive.startswith(b'\x1f\x8b')
        self.compose('start', 'game')
        self.wait_for_health()
        return archive


@contextmanager
def deployment(parent, backup=None):
    stack = Deployment(parent)
    try:
        stack.start(backup)
        yield stack
    finally:
        # Only the random project and the volumes created exclusively for this test.
        stack.compose('down', '--volumes', '--rmi', 'local')

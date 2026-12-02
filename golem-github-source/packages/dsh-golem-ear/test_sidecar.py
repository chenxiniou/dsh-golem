import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

SCRIPT = str(Path(__file__).with_name("voiceprint_server.py"))
MODEL = os.environ.get("GOLEM_VOICEPRINT_MODEL", str(Path.home() / ".dsh" / "golem-ear" / "models" / "campplus.onnx"))
WAV = os.environ.get("GOLEM_TEST_WAV", str(Path(__file__).with_name("test-chunk.wav")))

proc = subprocess.Popen([sys.executable, SCRIPT, "--model", MODEL], stdout=subprocess.PIPE, text=True)
port = None
start = time.time()
while time.time() - start < 30:
    line = proc.stdout.readline()
    if line == "" and proc.poll() is not None:
        break
    line = line.strip()
    if line:
        print("sidecar:", line)
    if line.startswith("PORT"):
        port = int(line.split()[1])
        break
if not port:
    proc.kill()
    raise SystemExit("no port")

base = f"http://127.0.0.1:{port}"


def call(path, data=None, ctype="application/json"):
    req = urllib.request.Request(base + path, data=data, headers={"content-type": ctype})
    with urllib.request.urlopen(req, timeout=60) as res:
        return res.status, res.read()


code, body = call("/health")
print("health", code, body.decode())

wav = open(WAV, "rb").read()
code, body = call("/embed", wav, "audio/wav")
print("embed", code, len(json.loads(body)["embedding"]))
emb = json.loads(body)["embedding"]

payload = json.dumps({"audio": base64.b64encode(wav).decode(), "templates": [emb, emb], "threshold": 0.55}).encode()
code, body = call("/verify", payload)
print("verify", code, body.decode())

code, body = call("/loopback/start", b"", "application/json")
print("loopback start", code, body.decode())
code, body = call("/loopback/status")
print("loopback status", code, body.decode())
time.sleep(1)
code, body = call("/loopback/stop", b"")
print("loopback stop", code, body.decode())

proc.kill()

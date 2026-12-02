#!/usr/bin/env python3
"""戈莱姆语言器官的本地 VITS 合成服务（sherpa-onnx）。

由 dsh-golem-language 的宿主进程拉起，只在 127.0.0.1 随机端口监听：
  GET  /health                -> { ok, ready, sampleRate }
  POST /tts     (JSON)        -> { text, speed } -> audio/wav（PCM16 单声道）
"""

import argparse
import io
import json
import sys
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

RATE = 16000
LOCK = threading.Lock()
TTS = None


def log(message):
    print(message, flush=True)


def find_files(root):
    from pathlib import Path

    base = Path(root)
    if not base.is_dir():
        return None
    tokens = sorted(base.rglob("tokens.txt"))
    onnx = sorted(base.rglob("*.onnx"))
    if not tokens or not onnx:
        return None
    model = next((p for p in onnx if p.name == "model.onnx"), onnx[0])
    lexicon = sorted(model.parent.glob("lexicon.txt"))
    data_dir = next((p for p in model.parent.iterdir() if p.is_dir() and "espeak" in p.name.lower()), None)
    dict_dir = next((p for p in model.parent.iterdir() if p.is_dir() and "dict" in p.name.lower()), None)
    rule_fsts = [p for p in model.parent.glob("*.fst") if p.name in {"phone.fst", "date.fst", "number.fst", "new_heteronym.fst"}]
    return {
        "model": str(model),
        "tokens": str(tokens[0]),
        "lexicon": str(lexicon[0]) if lexicon else "",
        "data_dir": str(data_dir) if data_dir else "",
        "dict_dir": str(dict_dir) if dict_dir else "",
        "rule_fsts": [str(p) for p in rule_fsts],
    }


def build(model_dir, sid):
    import sherpa_onnx

    spec = find_files(model_dir)
    if spec is None:
        raise RuntimeError(f"没有找到 VITS 模型：{model_dir}")
    vits = sherpa_onnx.OfflineTtsVitsModelConfig(
        model=spec["model"],
        lexicon=spec["lexicon"],
        tokens=spec["tokens"],
        data_dir=spec["data_dir"],
        dict_dir=spec["dict_dir"],
    )
    model_config = sherpa_onnx.OfflineTtsModelConfig(vits=vits, num_threads=2, provider="cpu", debug=False)
    config = sherpa_onnx.OfflineTtsConfig(
        model=model_config,
        rule_fsts=",".join(spec.get("rule_fsts") or []),
        max_num_sentences=1,
    )
    tts = sherpa_onnx.OfflineTts(config)
    return tts, int(sid)


def wav_bytes(samples, rate):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        pcm = np.clip(np.asarray(samples, dtype=np.float32), -1.0, 1.0)
        w.writeframes((pcm * 32767.0).astype("<i2").tobytes())
    return buf.getvalue()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/health":
            ready = TTS is not None
            return self._json(200, {"ok": True, "ready": ready, "sampleRate": RATE})
        return self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path.split("?")[0] != "/tts":
            return self._json(404, {"ok": False, "error": "not found"})
        length = int(self.headers.get("content-length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
            text = str(payload.get("text") or "").strip()
            if not text:
                return self._json(400, {"ok": False, "error": "text 为空"})
            speed = float(payload.get("speed") or 1.0)
            speed = max(0.5, min(2.0, speed))
            if TTS is None:
                return self._json(503, {"ok": False, "error": "VITS 模型未加载"})
            with LOCK:
                audio = TTS.generate(text, sid=SID, speed=speed)
            samples = np.asarray(audio.samples, dtype=np.float32)
            rate = int(audio.sample_rate or RATE)
            body = wav_bytes(samples, rate)
            self.send_response(200)
            self.send_header("content-type", "audio/wav")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as error:  # noqa: BLE001
            log(f"tts failed: {error}")
            return self._json(500, {"ok": False, "error": str(error)})


def main():
    global TTS, SID
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--sid", type=int, default=0)
    args = parser.parse_args()
    SID = args.sid
    try:
        TTS, SID = build(args.model_dir, args.sid)
        log(f"vits ready sid={SID}")
    except Exception as error:  # noqa: BLE001
        log(f"vits load failed: {error}")

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    log(f"PORT {server.server_address[1]}")
    server.serve_forever()


if __name__ == "__main__":
    main()

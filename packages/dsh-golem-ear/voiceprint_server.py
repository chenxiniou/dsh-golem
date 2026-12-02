#!/usr/bin/env python3
"""戈莱姆耳朵的本地服务：说话人嵌入（CAM++）+ 系统声音回环采集。

由 dsh-golem-ear 的宿主进程拉起，只在 127.0.0.1 上监听随机端口：
  GET  /health                 -> { ok, ready, dim }
  POST /embed     (WAV body)   -> { ok, embedding: number[], dim }
  POST /verify    (JSON)       -> { ok, score, match }
  POST /loopback/start         -> { ok, device }
  POST /loopback/stop          -> { ok }
  GET  /loopback/status        -> { ok, running, device }
  GET  /loopback/next?timeout= -> { ok, audio: "<base64 wav>" } 或 204

不负责识别文字（ASR 在宿主侧），也不写任何磁盘。
"""

import argparse
import base64
import io
import json
import queue
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import numpy as np

SR = 16000
BLOCK = 3200  # 200ms


def log(message):
    print(message, flush=True)


def wav_bytes(samples, rate=SR):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2").tobytes())
    return buf.getvalue()


def read_wav(data):
    with wave.open(io.BytesIO(data), "rb") as w:
        channels = w.getnchannels()
        width = w.getsampwidth()
        rate = w.getframerate()
        raw = w.readframes(w.getnframes())
    if width != 2:
        raise ValueError("只接受 PCM16 WAV")
    x = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        x = x.reshape(-1, channels).mean(axis=1)
    if rate != SR:
        n = max(1, int(len(x) * SR / rate))
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    return x


class Extractor:
    def __init__(self, model):
        import sherpa_onnx

        config = sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=model, num_threads=1, provider="cpu")
        self.ex = sherpa_onnx.SpeakerEmbeddingExtractor(config)
        self.dim = int(self.ex.dim)

    def embed(self, samples):
        stream = self.ex.create_stream()
        stream.accept_waveform(SR, samples)
        stream.input_finished()
        return [float(v) for v in self.ex.compute(stream)]


class Loopback:
    """WASAPI 回环：录“电脑正在放的声音”，按 VAD 切成句。"""

    def __init__(self, segments, threshold=0.006, silence_s=0.6, min_s=0.35, max_s=20):
        self.segments = segments
        self.threshold = threshold
        self.silence_s = silence_s
        self.min_s = min_s
        self.max_s = max_s
        self.running = False
        self.device = None
        self.thread = None
        self.lock = threading.Lock()

    def start(self):
        import soundcard as sc

        with self.lock:
            if self.running:
                return self.device
            speaker = sc.default_speaker()
            mic = sc.get_microphone(id=str(speaker.name), include_loopback=True)
            self.device = str(speaker.name)
            self.running = True
            self.thread = threading.Thread(target=self._run, args=(mic,), daemon=True)
            self.thread.start()
            return self.device

    def stop(self):
        with self.lock:
            self.running = False
        return True

    def _run(self, mic):
        active = False
        buf = []
        silence = 0.0
        started = 0.0
        try:
            with mic.recorder(samplerate=SR, channels=1, blocksize=BLOCK) as rec:
                while self.running:
                    data = rec.record(numframes=BLOCK)
                    if data is None or len(data) == 0:
                        continue
                    x = np.asarray(data[:, 0], dtype=np.float32)
                    rms = float(np.sqrt(np.mean(x * x))) if len(x) else 0.0
                    block_s = len(x) / SR
                    if not active:
                        if rms > self.threshold:
                            active = True
                            started = time.time()
                            buf = [x.copy()]
                            silence = 0.0
                    else:
                        buf.append(x.copy())
                        silence = silence + block_s if rms <= self.threshold else 0.0
                        duration = time.time() - started
                        if silence >= self.silence_s or duration >= self.max_s:
                            audio = np.concatenate(buf) if buf else np.zeros(0, dtype=np.float32)
                            if len(audio) / SR >= self.min_s:
                                try:
                                    self.segments.put_nowait(audio)
                                except queue.Full:
                                    pass
                            active = False
                            buf = []
        except Exception as error:  # 设备被拔/独占：退出线程，状态置为停止
            log(f"loopback error: {error}")
            self.running = False


class Handler(BaseHTTPRequestHandler):
    server_version = "golem-ear/0.2"

    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        length = int(self.headers.get("content-length") or 0)
        return self.rfile.read(length) if length else b""

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/health":
            return self._json(200, {"ok": True, "ready": self.server.extractor is not None, "dim": self.server.extractor.dim if self.server.extractor else 0})
        if url.path == "/loopback/status":
            lb = self.server.loopback
            return self._json(200, {"ok": True, "running": lb.running, "device": lb.device})
        if url.path == "/loopback/next":
            timeout = 20.0
            try:
                timeout = float(parse_qs(url.query).get("timeout", ["20"])[0])
            except ValueError:
                timeout = 20.0
            try:
                audio = self.server.segments.get(timeout=max(1.0, min(60.0, timeout)))
            except queue.Empty:
                self.send_response(204)
                self.send_header("content-length", "0")
                self.end_headers()
                return
            return self._json(200, {"ok": True, "audio": base64.b64encode(wav_bytes(audio)).decode("ascii")})
        return self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        url = urlparse(self.path)
        body = self._body()
        try:
            if url.path == "/embed":
                if self.server.extractor is None:
                    return self._json(503, {"ok": False, "error": "声纹模型未加载"})
                if not body:
                    return self._json(400, {"ok": False, "error": "empty audio"})
                embedding = self.server.extractor.embed(read_wav(body))
                return self._json(200, {"ok": True, "embedding": embedding, "dim": self.server.extractor.dim})

            if url.path == "/verify":
                if self.server.extractor is None:
                    return self._json(503, {"ok": False, "error": "声纹模型未加载"})
                payload = json.loads(body.decode("utf-8") or "{}")
                audio_b64 = payload.get("audio") or ""
                templates = payload.get("templates") or []
                if not audio_b64 or not templates:
                    return self._json(400, {"ok": False, "error": "audio/templates 为空"})
                samples = read_wav(base64.b64decode(audio_b64))
                vector = np.asarray(self.server.extractor.embed(samples), dtype=np.float32)
                best = -1.0
                for tpl in templates:
                    t = np.asarray(tpl, dtype=np.float32)
                    denom = float(np.linalg.norm(vector) * np.linalg.norm(t))
                    if denom <= 0:
                        continue
                    best = max(best, float(np.dot(vector, t) / denom))
                threshold = float(payload.get("threshold") or 0.55)
                return self._json(200, {"ok": True, "score": best, "match": best >= threshold})

            if url.path == "/loopback/start":
                device = self.server.loopback.start()
                return self._json(200, {"ok": True, "device": device})

            if url.path == "/loopback/stop":
                self.server.loopback.stop()
                return self._json(200, {"ok": True})

            return self._json(404, {"ok": False, "error": "not found"})
        except Exception as error:
            log(f"request {url.path} failed: {error}")
            return self._json(500, {"ok": False, "error": str(error)})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--threshold", type=float, default=0.006)
    args = parser.parse_args()

    extractor = None
    try:
        extractor = Extractor(args.model)
        log(f"model ready dim={extractor.dim}")
    except Exception as error:
        log(f"model load failed: {error}")

    segments = queue.Queue(maxsize=8)
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    server.extractor = extractor
    server.segments = segments
    server.loopback = Loopback(segments, threshold=args.threshold)
    log(f"PORT {server.server_address[1]}")
    server.serve_forever()


if __name__ == "__main__":
    main()

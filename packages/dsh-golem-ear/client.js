window.__ModuleLoader__.load({
  id: "dsh-golem-ear",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useRef, useCallback } = react;

    // ── 样式（与 Golems 区域保持一致的观感） ──────────────────────────────
    const STYLE_ID = "dsh-golem-ear-style";
    const CSS = `
.dsh-golem-region { border-bottom: 1px solid var(--dsw-alias-border-l2, #e5e6eb); }
.dsh-golem-region__head { box-sizing: border-box; cursor: pointer; width: 100%; text-align: left; background: transparent; border: none; font: inherit; color: var(--dsw-alias-label-primary, #1f2329); display: flex; align-items: center; gap: 8px; padding: 14px 4px; }
.dsh-golem-region__head:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-region__chev { width: 14px; font-size: 12px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-region__title { font-size: 15px; font-weight: 600; }
.dsh-golem-region__badge { margin-left: auto; font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--dsw-alias-fill-secondary, #f2f3f5); color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-region__badge.is-off { color: var(--dsw-alias-state-warning-primary, #ff7d00); }
.dsh-golem-region__body { padding: 2px 4px 18px 26px; display: flex; flex-direction: column; gap: 12px; }
.dsh-golem-ear-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-ear-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1,#f0f1f3); }
.dsh-golem-ear-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary,#646a73); cursor: pointer; }
.dsh-golem-ear-tab.is-on { color: var(--dsw-alias-accent,#3370ff); border-bottom-color: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-ear-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); background: var(--dsw-alias-bg-primary, #fff); color: inherit; cursor: pointer; }
.dsh-golem-ear-btn:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-ear-btn.is-primary { background: var(--dsw-alias-accent, #3370ff); border-color: transparent; color: #fff; }
.dsh-golem-ear-btn.is-danger { color: var(--dsw-alias-state-error-primary, #f53f3f); border-color: currentColor; }
.dsh-golem-ear-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-ear-input, .dsh-golem-ear-select { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-ear-input[type="range"] { padding: 0; border: none; background: transparent; }
.dsh-golem-ear-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-ear-hint.is-error { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-ear-level { flex: 1 1 140px; height: 6px; border-radius: 3px; background: var(--dsw-alias-fill-secondary, #f2f3f5); overflow: hidden; min-width: 80px; }
.dsh-golem-ear-level > i { display: block; height: 100%; width: 0; background: var(--dsw-alias-accent, #3370ff); transition: width .08s linear; }
.dsh-golem-ear-log { display: flex; flex-direction: column; gap: 4px; max-height: 140px; overflow: auto; }
.dsh-golem-ear-log__item { display: flex; gap: 8px; font-size: 12px; line-height: 18px; }
.dsh-golem-ear-log__time { flex: 0 0 auto; color: var(--dsw-alias-label-tertiary, #646a73); font-variant-numeric: tabular-nums; }
.dsh-golem-ear-log__text { flex: 1 1 auto; min-width: 0; word-break: break-word; }
.dsh-golem-ear-field { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-ear-partial { font-size: 13px; line-height: 20px; padding: 6px 10px; border-radius: 8px; background: var(--dsw-alias-fill-secondary, #f2f3f5); color: var(--dsw-alias-label-secondary, #4e5969); word-break: break-word; }
.dsh-golem-ear-sep { height: 1px; background: var(--dsw-alias-border-l1, #f0f1f3); }
.dsh-golem-ear-switch { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); cursor: pointer; }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-ear/api";
    const CHUNK_MS = 1500;   // 长句边说边发：每段多长
    const OVERLAP_MS = 300;  // 段间重叠，避免切在词中间
    const LONG_SPEECH_MS = 3000; // 短句不切片，超过这个时长才开始分片
    const MIN_MS = 300;

    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) {
        throw new Error((data && data.error) || ("HTTP " + res.status));
      }
      return data;
    }

    const jsonBody = (body) => ({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    // ── 音频工具 ──────────────────────────────────────────────────────────
    function concatChunks(chunks) {
      let total = 0;
      for (const c of chunks) total += c.length;
      const out = new Float32Array(total);
      let offset = 0;
      for (const c of chunks) { out.set(c, offset); offset += c.length; }
      return out;
    }

    function tailFrames(frames, ms, rate) {
      const want = Math.round((ms / 1000) * rate);
      let count = 0;
      const out = [];
      for (let i = frames.length - 1; i >= 0 && count < want; i--) {
        out.unshift(frames[i]);
        count += frames[i].length;
      }
      return out;
    }

    function resampleLinear(data, from, to) {
      if (from === to || !data.length) return data;
      const ratio = from / to;
      const length = Math.max(1, Math.round(data.length / ratio));
      const out = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        const pos = i * ratio;
        const left = Math.floor(pos);
        const right = Math.min(left + 1, data.length - 1);
        const frac = pos - left;
        out[i] = data[left] * (1 - frac) + data[right] * frac;
      }
      return out;
    }

    function toWavBlob(samples, sampleRate) {
      const pcm = resampleLinear(samples, Math.round(sampleRate), 16000);
      const buffer = new ArrayBuffer(44 + pcm.length * 2);
      const view = new DataView(buffer);
      const write = (offset, text) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
      write(0, "RIFF");
      view.setUint32(4, 36 + pcm.length * 2, true);
      write(8, "WAVE");
      write(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 16000, true);
      view.setUint32(28, 16000 * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      write(36, "data");
      view.setUint32(40, pcm.length * 2, true);
      for (let i = 0; i < pcm.length; i++) {
        const s = Math.max(-1, Math.min(1, pcm[i]));
        view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      }
      return new Blob([buffer], { type: "audio/wav" });
    }

    // ── 文本拼接：分片之间用最长公共前后缀去重 ────────────────────────────
    function mergeTwo(a, b) {
      if (!a) return b;
      if (!b) return a;
      const max = Math.min(a.length, b.length);
      for (let n = max; n >= 2; n--) {
        if (a.endsWith(b.slice(0, n))) return a + b.slice(n);
      }
      return a + b;
    }

    function mergeAll(parts) {
      let out = "";
      for (const part of parts) {
        const text = String(part || "").trim();
        if (text) out = mergeTwo(out, text);
      }
      return out;
    }

    // ── 采集引擎：放在模块级，离开设置页也不停 ────────────────────────────
    const EAR = {
      listeners: new Set(),
      running: false,
      phase: "idle", // idle | speech | transcribing
      level: 0,
      partial: "",
      error: null,
      cfg: { vadThreshold: 0.02, silenceMs: 900, minMs: 300, maxMs: 30000 },
      ac: null,
      stream: null,
      proc: null,
      gain: null,
      source: null,
      rec: null,
      queue: [],
      busy: false,
      results: [],
      confidences: [],
      failed: false,
      finalizing: false,
      enrollHandler: null,
      lastLevelAt: 0,
    };

    function notify() {
      for (const fn of [...EAR.listeners]) {
        try { fn(); } catch (e) { /* ignore */ }
      }
    }

    function snapshot() {
      return {
        running: EAR.running,
        phase: EAR.phase,
        level: EAR.level,
        partial: EAR.partial,
        error: EAR.error,
        speakerReject: EAR.speakerReject || null,
      };
    }

    function newRec() {
      return { active: false, current: [], currentMs: 0, all: [], carry: [], preroll: [], silence: 0, startedAt: 0 };
    }

    function enqueue(frames, rate) {
      if (!frames.length) return;
      EAR.queue.push({ frames, rate });
      if (!EAR.busy) void drain();
    }

    async function drain() {
      EAR.busy = true;
      while (EAR.queue.length) {
        const job = EAR.queue.shift();
        try {
          const blob = toWavBlob(concatChunks(job.frames), job.rate);
          const res = await fetch(API + "/chunk", {
            method: "POST",
            headers: { "content-type": "audio/wav" },
            body: blob,
          });
          const out = await res.json().catch(() => null);
          if (!res.ok || !out || out.ok === false) throw new Error((out && out.error) || ("HTTP " + res.status));
          const text = String(out.text || "").trim();
          if (text) {
            EAR.results.push(text);
            if (Number.isFinite(Number(out.confidence))) EAR.confidences.push(Number(out.confidence));
            EAR.partial = mergeAll(EAR.results);
            notify();
          }
        } catch (e) {
          EAR.failed = true;
          EAR.error = "分片识别失败：" + msgOf(e);
          notify();
        }
      }
      EAR.busy = false;
      if (EAR.finalizing) void commit();
    }

    async function commit() {
      EAR.finalizing = false;
      const rec = EAR.rec;
      const text = mergeAll(EAR.results).trim();
      const confidence = EAR.confidences.length ? Math.min(...EAR.confidences) : null;
      const duration = rec && rec.startedAt ? Date.now() - rec.startedAt : 0;
      const rate = EAR.ac ? EAR.ac.sampleRate : 16000;
      EAR.phase = "transcribing";
      notify();
      try {
        const wavBlob = toWavBlob(concatChunks(rec ? rec.all : []), rate);
        if (duration < (EAR.cfg.minMs || MIN_MS)) {
          // 太短，丢弃
        } else if (EAR.enrollHandler) {
          // 声纹收录：把这一整句交给注册接口，不发给认知
          const res = await fetch(API + "/voiceprint/enroll", {
            method: "POST",
            headers: { "content-type": "audio/wav" },
            body: wavBlob,
          });
          const out = await res.json().catch(() => null);
          if (!res.ok || !out || out.ok === false) throw new Error((out && out.error) || ("HTTP " + res.status));
          const handler = EAR.enrollHandler;
          EAR.enrollHandler = null;
          if (handler) handler(out);
        } else if (EAR.failed || (!text && duration > 0)) {
          // 分片失败或全空：回退整段识别（服务端会直接发 percept）
          const res = await fetch(API + "/transcribe", {
            method: "POST",
            headers: { "content-type": "audio/wav" },
            body: wavBlob,
          });
          const out = await res.json().catch(() => null);
          if (!res.ok || !out || out.ok === false) throw new Error((out && out.error) || ("HTTP " + res.status));
        } else if (text) {
          const res = await fetch(API + "/commit?text=" + encodeURIComponent(text) + "&source=mic" + (confidence === null ? "" : "&confidence=" + encodeURIComponent(confidence)), {
            method: "POST",
            headers: { "content-type": "audio/wav" },
            body: wavBlob,
          });
          const out = await res.json().catch(() => null);
          if (!res.ok || !out || out.ok === false) throw new Error((out && out.error) || ("HTTP " + res.status));
          if (out.emitted === false && out.reason === "speaker") {
            EAR.speakerReject = { score: out.score, at: Date.now() };
            notify();
          }
        }
      } catch (e) {
        EAR.error = "识别失败：" + msgOf(e);
      }
      EAR.results = [];
      EAR.confidences = [];
      EAR.failed = false;
      EAR.partial = "";
      EAR.phase = "idle";
      EAR.rec = newRec();
      notify();
    }

    function cutChunk(rate) {
      const rec = EAR.rec;
      if (!rec || rec.currentMs < 200) return;
      const frames = rec.carry.length ? [...rec.carry, ...rec.current] : rec.current.slice();
      rec.carry = tailFrames(rec.current, OVERLAP_MS, rate);
      rec.current = [];
      rec.currentMs = 0;
      enqueue(frames, rate);
    }

    function finalize() {
      const rec = EAR.rec;
      if (!rec || !rec.active || EAR.finalizing) return;
      rec.active = false;
      EAR.finalizing = true;
      EAR.phase = "transcribing";
      notify();
      const rate = EAR.ac ? EAR.ac.sampleRate : 16000;
      if (rec.currentMs > 50) {
        const frames = rec.carry.length ? [...rec.carry, ...rec.current] : rec.current.slice();
        rec.current = [];
        rec.currentMs = 0;
        rec.carry = [];
        enqueue(frames, rate);
      }
      if (!EAR.busy) void commit();
    }

    function onFrame(input, rate) {
      if (!EAR.running) return;
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      const rms = Math.sqrt(sum / input.length);
      const now = performance.now();
      if (now - EAR.lastLevelAt > 100) {
        EAR.lastLevelAt = now;
        EAR.level = rms;
        notify();
      }
      const rec = EAR.rec;
      if (!rec) return;
      const conf = EAR.cfg || {};
      const threshold = typeof conf.vadThreshold === "number" ? conf.vadThreshold : 0.02;
      const bufMs = (input.length / rate) * 1000;

      // 上一句正在提交时不接新句，避免两句话的文本搅在一起
      if (EAR.phase === "transcribing" && !rec.active) return;

      if (!rec.active) {
        rec.preroll.push(Float32Array.from(input));
        const keep = Math.max(2, Math.ceil(400 / Math.max(1, bufMs)));
        while (rec.preroll.length > keep) rec.preroll.shift();
        if (rms > threshold) {
          rec.active = true;
          rec.startedAt = Date.now();
          rec.current = rec.preroll.slice();
          rec.all = rec.preroll.slice();
          rec.currentMs = bufMs * rec.current.length;
          rec.preroll = [];
          rec.silence = 0;
          rec.carry = [];
          rec.chunking = false;
          rec.totalMs = 0;
          EAR.phase = "speech";
          EAR.partial = "";
          EAR.results = [];
          EAR.failed = false;
          notify();
        }
        return;
      }

      const frame = Float32Array.from(input);
      rec.current.push(frame);
      rec.all.push(frame);
      rec.currentMs += bufMs;
      rec.totalMs = (rec.totalMs || 0) + bufMs;
      if (rec.totalMs >= LONG_SPEECH_MS) rec.chunking = true;
      if (rec.chunking && rec.currentMs >= CHUNK_MS) cutChunk(rate);
      if (rms <= threshold) {
        rec.silence += bufMs;
        if (rec.silence >= (conf.silenceMs || 900)) finalize();
      } else {
        rec.silence = 0;
      }
      if (Date.now() - rec.startedAt >= (conf.maxMs || 30000)) finalize();
    }

    async function start() {
      if (EAR.running) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      let ac;
      try { ac = new AudioCtor({ sampleRate: 16000 }); } catch (e) { ac = new AudioCtor(); }
      if (ac.state === "suspended") {
        try { await ac.resume(); } catch (e) { /* 需要用户手势 */ }
      }
      if (ac.state !== "running") {
        try { stream.getTracks().forEach((track) => track.stop()); } catch (e) { /* ignore */ }
        try { await ac.close(); } catch (e) { /* ignore */ }
        EAR.running = false;
        EAR.error = "浏览器还没允许音频，请点一下「开始听」";
        notify();
        return;
      }
      const source = ac.createMediaStreamSource(stream);
      const proc = ac.createScriptProcessor(4096, 1, 1);
      const gain = ac.createGain();
      gain.gain.value = 0;
      source.connect(proc);
      proc.connect(gain);
      gain.connect(ac.destination);
      proc.onaudioprocess = (event) => onFrame(event.inputBuffer.getChannelData(0), ac.sampleRate);
      EAR.ac = ac;
      EAR.stream = stream;
      EAR.proc = proc;
      EAR.gain = gain;
      EAR.source = source;
      EAR.rec = newRec();
      EAR.running = true;
      EAR.phase = "idle";
      EAR.error = null;
      EAR.results = [];
      EAR.failed = false;
      EAR.partial = "";
      notify();
    }

    async function stop() {
      EAR.running = false;
      EAR.finalizing = false;
      EAR.enrollHandler = null;
      try { if (EAR.proc) EAR.proc.disconnect(); } catch (e) { /* ignore */ }
      try { if (EAR.source) EAR.source.disconnect(); } catch (e) { /* ignore */ }
      try { if (EAR.gain) EAR.gain.disconnect(); } catch (e) { /* ignore */ }
      try { if (EAR.stream) EAR.stream.getTracks().forEach((track) => track.stop()); } catch (e) { /* ignore */ }
      try { if (EAR.ac) await EAR.ac.close(); } catch (e) { /* ignore */ }
      EAR.ac = null;
      EAR.stream = null;
      EAR.proc = null;
      EAR.gain = null;
      EAR.source = null;
      EAR.rec = newRec();
      EAR.queue = [];
      EAR.busy = false;
      EAR.results = [];
      EAR.failed = false;
      EAR.partial = "";
      EAR.level = 0;
      EAR.phase = "idle";
      notify();
    }

    function beginHold() {
      if (!EAR.rec) EAR.rec = newRec();
      const rec = EAR.rec;
      rec.active = true;
      rec.startedAt = Date.now();
      rec.current = [];
      rec.all = [];
      rec.carry = [];
      rec.silence = 0;
      rec.currentMs = 0;
      EAR.phase = "speech";
      EAR.results = [];
      EAR.failed = false;
      EAR.partial = "";
      notify();
    }

    function useEar() {
      const [snap, setSnap] = useState(snapshot);
      useEffect(() => {
        const fn = () => setSnap(snapshot());
        EAR.listeners.add(fn);
        return () => EAR.listeners.delete(fn);
      }, []);
      return snap;
    }

    function fmtTime(ts) {
      const d = new Date(ts);
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0");
    }

    // ── 听觉面板 ──────────────────────────────────────────────────────────
    function EarPanel() {
      const live = useEar();
      const [data, setData] = useState(null);
      const [cfg, setCfgState] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const [tab, setTab] = useState("overview");
      const [autoTried, setAutoTried] = useState(false);
      const [enrollMsg, setEnrollMsg] = useState("");
      const [vpBusy, setVpBusy] = useState(false);
      const [now, setNow] = useState(Date.now());

      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
      }, []);

      const cfgRef = useRef(null);

      const setCfg = useCallback((next) => {
        cfgRef.current = next;
        EAR.cfg = next;
        setCfgState(next);
      }, []);

      const refresh = useCallback(async () => {
        try {
          const s = await call("/state");
          setData(s);
          if (!cfgRef.current) setCfg(s.config);
          setError(null);
          return s;
        } catch (e) {
          setError(msgOf(e));
          return null;
        }
      }, [setCfg]);

      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 10000);
        return () => clearInterval(timer);
      }, [refresh]);

      useEffect(() => {
        if (data && data.power === false && EAR.running) void stop();
      }, [data]);

      // 常听：页面首次挂载时，如果浏览器已授权麦克风就自动开始（不弹权限框）
      useEffect(() => {
        if (autoTried) return;
        setAutoTried(true);
        (async () => {
          try {
            const s = await refresh();
            if (!s || !s.config || s.config.alwaysListen !== true) return;
            if (EAR.running) return;
            let granted = false;
            try {
              const status = await navigator.permissions.query({ name: "microphone" });
              granted = status.state === "granted";
            } catch (e) { granted = false; }
            if (granted) await start();
          } catch (e) {
            setError("自动开麦失败：" + msgOf(e));
          }
        })();
      }, [autoTried, refresh]);

      const patch = useCallback(async (kv) => {
        const next = { ...(cfgRef.current || {}), ...kv };
        setCfg(next);
        try {
          const out = await call("/config", jsonBody(next));
          if (out.config) setCfg(out.config);
        } catch (e) {
          setError("保存失败：" + msgOf(e));
        }
      }, [setCfg]);

      const toggleListen = useCallback(async () => {
        setError(null);
        try {
          if (EAR.running) {
            await stop();
            await patch({ alwaysListen: false });
          } else {
            await start();
            if (!EAR.running) throw new Error(EAR.error || "麦克风没有启动");
            await patch({ alwaysListen: true });
          }
        } catch (e) {
          setError("麦克风打不开：" + msgOf(e));
        }
      }, [patch]);

      const holdStart = useCallback(async () => {
        try {
          if (!EAR.running) await start();
          if (!EAR.running) return;
          beginHold();
        } catch (e) {
          setError("麦克风打不开：" + msgOf(e));
        }
      }, []);

      const enrollOne = useCallback(async () => {
        setVpBusy(true);
        setError(null);
        try {
          if (!EAR.running) await start();
          if (!EAR.running) throw new Error(EAR.error || "麦克风没有启动");
          setEnrollMsg("请说一句…（说完自动收录）");
          EAR.enrollHandler = (out) => {
            const count = Number(out.count) || 0;
            const score = out.score === null || out.score === undefined ? "" : "（与已有模板 " + Number(out.score).toFixed(2) + "）";
            setEnrollMsg("已收录 " + count + "/3" + score);
            setVpBusy(false);
            refresh();
          };
        } catch (e) {
          setVpBusy(false);
          setError("收录失败：" + msgOf(e));
        }
      }, [refresh]);

      const clearVoiceprint = useCallback(async () => {
        setVpBusy(true);
        try {
          await call("/voiceprint", { method: "DELETE" });
          setEnrollMsg("声纹已清除");
          await refresh();
        } catch (e) {
          setError("清除失败：" + msgOf(e));
        } finally {
          setVpBusy(false);
        }
      }, [refresh]);

      const toggleAmbient = useCallback(async () => {
        const on = !(data && data.ambient && data.ambient.enabled);
        setBusy(true);
        setError(null);
        try {
          await call("/ambient", jsonBody({ enabled: on, minutes: (cfgRef.current && cfgRef.current.ambientMinutes) || 5 }));
          await refresh();
        } catch (e) {
          setError("系统声音：" + msgOf(e));
        } finally {
          setBusy(false);
        }
      }, [data, refresh]);

      const holdEnd = useCallback(() => { finalize(); }, []);

      const prepare = useCallback(async () => {
        setBusy(true);
        try { await call("/prepare", jsonBody({})); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      }, [refresh]);

      const engines = (data && data.engines) || {};
      const providers = (data && data.providers) || [];
      const history = (data && data.history) || [];
      const alwaysListen = !!(cfg && cfg.alwaysListen);
      const speaking = live.phase === "speech";
      const transcribing = live.phase === "transcribing";
      const badge = live.running ? (speaking ? "正在听" : transcribing ? "识别中" : "麦克风开") : "麦克风关";
      const levelPct = Math.min(100, Math.round(live.level * 500));
      const vp = (data && data.voiceprint) || {};
      const vpCount = vp.count || 0;
      const ambientOn = !!(data && data.ambient && data.ambient.enabled);
      const ambientLeft = ambientOn ? Math.max(0, Math.ceil(((data.ambient.until || 0) - now) / 1000)) : 0;

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "听觉感知"),
          h("span", { className: "dsh-golem-region__badge" + (live.running ? "" : " is-off") }, badge)
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-ear-tabs" },
            [["overview", "概览"], ["voiceprint", "声纹"], ["settings", "设置"], ["history", "记录"]].map(([key, label]) =>
              h("button", {
                key, type: "button",
                className: "dsh-golem-ear-tab" + (tab === key ? " is-on" : ""),
                onClick: () => setTab(key),
              }, label))),
          error ? h("div", { className: "dsh-golem-ear-hint is-error" }, error) : null,
          live.error ? h("div", { className: "dsh-golem-ear-hint is-error" }, live.error) : null,

          tab === "overview" && h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("div", { className: "dsh-golem-ear-hint" },
              "器官只负责听：短句整段识别，超过 3 秒的长句才分片（每 " + Math.round(CHUNK_MS / 100) / 10 + "s 一段，段间重叠去重），说完只补最后一段；结果作为 golem/percept 交给驱动器。"),
            h("div", { className: "dsh-golem-ear-row" },
              h("label", { className: "dsh-golem-ear-switch" },
                h("input", { type: "checkbox", checked: alwaysListen, onChange: toggleListen }),
                "常听（离开设置页也不停）"),
              h("button", { className: "dsh-golem-ear-btn" + (live.running ? " is-danger" : " is-primary"), onClick: toggleListen },
                live.running ? "停止" : "开始听"),
              h("button", {
                className: "dsh-golem-ear-btn",
                onPointerDown: holdStart,
                onPointerUp: holdEnd,
                onPointerLeave: holdEnd,
              }, "按住说"),
              h("div", { className: "dsh-golem-ear-level" }, h("i", { style: { width: levelPct + "%" } })),
              h("span", { className: "dsh-golem-ear-hint" },
                speaking ? "收音中…" : transcribing ? "识别中…" : (live.running ? "等你说" : "未开麦"))
            ),
            (live.partial || speaking) ? h("div", { className: "dsh-golem-ear-partial" }, live.partial || "（正在听…）") : null,
            h("div", { className: "dsh-golem-ear-row" },
              h("label", { className: "dsh-golem-ear-switch" },
                h("input", { type: "checkbox", checked: ambientOn, onChange: toggleAmbient }),
                "接收系统声音（电脑里在放的声音）"),
              ambientOn ? h("span", { className: "dsh-golem-ear-hint" }, "剩余 " + ambientLeft + " 秒") : null
            ),
            h("div", { className: "dsh-golem-ear-hint" }, "默认不采系统声音；只有你让认知器官开启（或在这里手动打开）后，电脑里的声音才会进入对话。")
          ),

          tab === "voiceprint" && h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("label", { className: "dsh-golem-ear-switch" },
              h("input", {
                type: "checkbox",
                checked: !(cfg && cfg.vpEnabled === false),
                onChange: (e) => patch({ vpEnabled: e.target.checked }),
              }),
              "启用声纹过滤"),
            h("div", { className: "dsh-golem-ear-hint" }, "关闭后不校验声纹，谁说话都收；开启后只认已注册的声音。"),
            h("div", { className: "dsh-golem-ear-row" },
              h("span", { className: "dsh-golem-ear-hint" },
                "声纹：" + (vpCount > 0
                  ? "已注册 " + vpCount + " 条" + (vp.lastScore != null ? " · 上次 " + (vp.lastVerdict ? "本人" : "非本人") + " " + Number(vp.lastScore).toFixed(2) : "")
                  : "未注册（录三句后只认你的声音）")),
              h("button", { className: "dsh-golem-ear-btn", disabled: vpBusy || transcribing, onClick: enrollOne },
                vpBusy ? "请说…" : (vpCount > 0 ? "再录一句" : "录声纹（3 句）")),
              h("button", { className: "dsh-golem-ear-btn", disabled: vpBusy || vpCount === 0, onClick: clearVoiceprint }, "清除声纹")
            ),
            enrollMsg ? h("div", { className: "dsh-golem-ear-hint" }, enrollMsg) : null,
            vpCount > 0 && vp.sidecar && vp.sidecar.phase !== "ready"
              ? h("div", { className: "dsh-golem-ear-hint" }, "声纹服务：" + (vp.sidecar.phase || "idle") + (vp.sidecar.error ? " · " + vp.sidecar.error : ""))
              : null,
            live.speakerReject
              ? h("div", { className: "dsh-golem-ear-hint is-error" }, "刚才那句不是本人（相似度 " + Number(live.speakerReject.score || 0).toFixed(2) + "），已忽略")
              : null
          ),

          tab === "settings" && h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("div", { className: "dsh-golem-ear-row" },
              h("label", { className: "dsh-golem-ear-field" }, "引擎",
                h("select", {
                  className: "dsh-golem-ear-select",
                  value: (cfg && cfg.engine) || "auto",
                  onChange: (e) => patch({ engine: e.target.value }),
                },
                  h("option", { value: "auto" }, "自动（本地优先）"),
                  h("option", { value: "speechToText" }, "本地 speechToText"),
                  h("option", { value: "pet" }, "桌宠 /voice/hear")
                )),
              h("label", { className: "dsh-golem-ear-field" }, "语言",
                h("select", {
                  className: "dsh-golem-ear-select",
                  value: (cfg && cfg.language) || "zh",
                  onChange: (e) => patch({ language: e.target.value }),
                },
                  h("option", { value: "zh" }, "中文"),
                  h("option", { value: "en" }, "英文"),
                  h("option", { value: "auto" }, "自动")
                )),
              h("label", { className: "dsh-golem-ear-field" }, "唤醒词",
                h("input", {
                  className: "dsh-golem-ear-input",
                  value: (cfg && cfg.wakeWord) || "",
                  placeholder: "留空 = 听到就发",
                  onChange: (e) => patch({ wakeWord: e.target.value }),
                }))
            ),
            h("div", { className: "dsh-golem-ear-row" },
              h("label", { className: "dsh-golem-ear-switch" },
                h("input", {
                  type: "checkbox",
                  checked: !(cfg && cfg.autoLoadLocal === false),
                  onChange: (e) => patch({ autoLoadLocal: e.target.checked }),
                }),
                "自动加载本地识别引擎"),
              data && data.local && data.local.preparing
                ? h("span", { className: "dsh-golem-ear-hint" }, "本地模型加载中…")
                : null,
              data && data.local && data.local.error
                ? h("span", { className: "dsh-golem-ear-hint is-error" }, data.local.error)
                : null
            ),
            h("div", { className: "dsh-golem-ear-row" },
              h("label", { className: "dsh-golem-ear-field" }, "VAD 门槛",
                h("input", {
                  type: "range", min: 0.005, max: 0.08, step: 0.002,
                  className: "dsh-golem-ear-input",
                  value: (cfg && typeof cfg.vadThreshold === "number") ? cfg.vadThreshold : 0.02,
                  onChange: (e) => patch({ vadThreshold: Number(e.target.value) }),
                })),
              h("label", { className: "dsh-golem-ear-field" }, "句尾静音(ms)",
                h("input", {
                  type: "number", min: 200, max: 3000, step: 50,
                  className: "dsh-golem-ear-input", style: { width: 84 },
                  value: (cfg && cfg.silenceMs) || 700,
                  onChange: (e) => patch({ silenceMs: Number(e.target.value) || 700 }),
                })),
              h("button", { className: "dsh-golem-ear-btn", disabled: providers.length === 0 || busy, onClick: prepare },
                busy ? "准备中…" : "准备本地模型")
            ),
            h("div", { className: "dsh-golem-ear-hint" },
              "引擎：" + (engines.speechToText ? "本地可用" : "本地不可用") +
              " · 桌宠：" + (engines.pet ? "在线" : "离线") +
              (providers.length ? " · 提供者 " + providers.map((p) => p.name + "(" + (p.preparation ? p.preparation.phase : "?") + ")").join(" / ") : ""))
          ),

          tab === "history" && h("div", { className: "dsh-golem-ear-log" },
            history.length === 0
              ? h("div", { className: "dsh-golem-ear-hint" }, "还没有听到内容。")
              : history.slice().reverse().slice(0, 10).map((item, index) =>
                  h("div", { className: "dsh-golem-ear-log__item", key: item.at + "-" + index },
                    h("span", { className: "dsh-golem-ear-log__time" }, fmtTime(item.at)),
                    h("span", { className: "dsh-golem-ear-log__text" }, item.text),
                    h("span", { className: "dsh-golem-ear-hint" }, item.engine + " " + item.latencyMs + "ms")
                  )))
        )
      );
    }

    function apply(ctx) {
      // 替换内置听觉区域：同 id(hearing) + 更低 priority(0) 胜出；卸载本插件后内置自动恢复。
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "hearing",
        priority: 0,
        order: 20,
        label: () => "听觉感知",
      }, () => h(EarPanel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

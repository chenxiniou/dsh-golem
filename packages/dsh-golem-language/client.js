window.__ModuleLoader__.load({
  id: "dsh-golem-language",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback } = react;

    const STYLE_ID = "dsh-golem-language-style";
    const CSS = `
.dsh-golem-region { border-bottom: 1px solid var(--dsw-alias-border-l2, #e5e6eb); }
.dsh-golem-region__head { box-sizing: border-box; cursor: pointer; width: 100%; text-align: left; background: transparent; border: none; font: inherit; color: var(--dsw-alias-label-primary, #1f2329); display: flex; align-items: center; gap: 8px; padding: 14px 4px; }
.dsh-golem-region__head:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-region__chev { width: 14px; font-size: 12px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-region__title { font-size: 15px; font-weight: 600; }
.dsh-golem-region__badge { margin-left: auto; font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--dsw-alias-fill-secondary, #f2f3f5); color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-region__badge.is-off { color: var(--dsw-alias-state-warning-primary, #ff7d00); }
.dsh-golem-region__badge.is-live { color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-region__body { padding: 2px 4px 18px 26px; display: flex; flex-direction: column; gap: 12px; }
.dsh-golem-lang-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-lang-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1,#f0f1f3); }
.dsh-golem-lang-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary,#646a73); cursor: pointer; }
.dsh-golem-lang-tab.is-on { color: var(--dsw-alias-accent,#3370ff); border-bottom-color: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-lang-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); background: var(--dsw-alias-bg-primary, #fff); color: inherit; cursor: pointer; }
.dsh-golem-lang-btn:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-lang-btn.is-primary { background: var(--dsw-alias-accent, #3370ff); border-color: transparent; color: #fff; }
.dsh-golem-lang-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-lang-input, .dsh-golem-lang-select { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-lang-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-lang-hint.is-error { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-lang-field { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-lang-sep { height: 1px; background: var(--dsw-alias-border-l1, #f0f1f3); }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-language/api";

    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }

    const jsonBody = (body) => ({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    // ── 全局播放器：挂在模块级，离开设置页也继续播 ────────────────────────
    const LANG = {
      es: null,
      audio: null,
      controller: null,
      playing: false,
      sayId: null,
      current: 0,
      total: 0,
      voice: "",
      error: null,
      listeners: new Set(),
    };

    function notify() {
      for (const fn of [...LANG.listeners]) {
        try { fn(); } catch (e) { /* ignore */ }
      }
    }

    function playerSnapshot() {
      return {
        playing: LANG.playing,
        sayId: LANG.sayId,
        current: LANG.current,
        total: LANG.total,
        voice: LANG.voice,
        error: LANG.error,
      };
    }

    function stopPlayer() {
      if (LANG.controller) {
        try { LANG.controller.abort(); } catch (e) { /* ignore */ }
        LANG.controller = null;
      }
      if (LANG.audio) {
        try { LANG.audio.pause(); } catch (e) { /* ignore */ }
        LANG.audio = null;
      }
      LANG.playing = false;
      LANG.current = 0;
      LANG.total = 0;
      LANG.sayId = null;
      notify();
    }

    async function fetchAudio(text, payload, signal) {
      const res = await fetch(API + "/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text,
          ...(payload.voice ? { voice: payload.voice } : {}),
          ...(payload.rate ? { rate: payload.rate } : {}),
        }),
        signal,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error((data && data.error) || ("TTS HTTP " + res.status));
      }
      return res.blob();
    }

    function playBlob(blob, volume, signal) {
      return new Promise((resolve, reject) => {
        const audio = new Audio(URL.createObjectURL(blob));
        LANG.audio = audio;
        audio.volume = typeof volume === "number" ? Math.max(0, Math.min(1, volume)) : 1;
        let settled = false;
        const finish = (error) => {
          if (settled) return;
          settled = true;
          URL.revokeObjectURL(audio.src);
          if (LANG.audio === audio) LANG.audio = null;
          if (error) reject(error);
          else resolve();
        };
        audio.onended = () => finish();
        audio.onerror = () => finish(new Error("音频播放失败"));
        signal.addEventListener("abort", () => {
          try { audio.pause(); } catch (e) { /* ignore */ }
          finish();
        }, { once: true });
        audio.play().catch((error) => finish(error));
      });
    }

    async function runSegments(payload, controller) {
      try {
        const segments = payload.segments || [];
        let prefetch = fetchAudio(segments[0], payload, controller.signal);
        for (let i = 0; i < segments.length; i++) {
          const blob = await prefetch;
          if (controller.signal.aborted) return;
          // 先预取下一句，再播这一句：边播边合成
          if (i + 1 < segments.length) prefetch = fetchAudio(segments[i + 1], payload, controller.signal);
          LANG.current = i + 1;
          notify();
          await playBlob(blob, payload.volume, controller.signal);
        }
        if (!controller.signal.aborted) {
          LANG.playing = false;
          LANG.current = 0;
          LANG.sayId = null;
          notify();
          void fetch(API + "/done", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: payload.id }),
          }).catch(() => {});
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        LANG.error = "播放失败：" + msgOf(error);
        LANG.playing = false;
        notify();
      }
    }

    function startSay(payload) {
      stopPlayer();
      LANG.sayId = payload.id;
      LANG.total = (payload.segments || []).length;
      LANG.current = 0;
      LANG.voice = payload.voice || "";
      LANG.error = null;
      LANG.playing = true;
      const controller = new AbortController();
      LANG.controller = controller;
      notify();
      void runSegments(payload, controller);
    }

    function ensureEvents() {
      if (LANG.es) return LANG.es;
      try {
        const es = new EventSource(API + "/events");
        es.addEventListener("say", (event) => {
          try { startSay(JSON.parse(event.data)); } catch (e) { LANG.error = msgOf(e); notify(); }
        });
        es.addEventListener("stop", () => stopPlayer());
        es.onerror = () => { /* EventSource 自动重连 */ };
        LANG.es = es;
      } catch (e) {
        LANG.error = "播放器连接失败：" + msgOf(e);
      }
      return LANG.es;
    }

    function usePlayer() {
      const [snap, setSnap] = useState(playerSnapshot);
      useEffect(() => {
        const fn = () => setSnap(playerSnapshot());
        LANG.listeners.add(fn);
        return () => LANG.listeners.delete(fn);
      }, []);
      return snap;
    }

    // ── 面板 ──────────────────────────────────────────────────────────────
    const RATES = ["-20%", "-10%", "+0%", "+10%", "+20%", "+30%"];

    function LanguagePanel() {
      const live = usePlayer();
      const [state, setState] = useState(null);
      const [voices, setVoices] = useState([]);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [testText, setTestText] = useState("你好，我是戈莱姆，现在可以说话了。");
      const [collapsed, setCollapsed] = useState(false);
      const [tab, setTab] = useState("overview");

      const cfg = (state && state.config) || null;

      const refresh = useCallback(async () => {
        try {
          const [s, v] = await Promise.all([
            call("/state"),
            call("/voices").catch(() => ({ providers: [] })),
          ]);
          setState(s);
          setVoices(v.providers || []);
          setError(null);
        } catch (e) {
          setError(msgOf(e));
        }
      }, []);

      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 10000);
        return () => clearInterval(timer);
      }, [refresh]);

      const patch = useCallback(async (kv) => {
        setBusy(true);
        try {
          const out = await call("/config", jsonBody(kv));
          setState((prev) => ({ ...(prev || {}), config: out.config }));
        } catch (e) {
          setError("保存失败：" + msgOf(e));
        } finally {
          setBusy(false);
        }
      }, []);

      const speakTest = useCallback(async () => {
        if (!testText.trim()) return;
        try { await call("/say", jsonBody({ text: testText })); }
        catch (e) { setError("试听失败：" + msgOf(e)); }
      }, [testText]);

      const stopNow = useCallback(async () => {
        try { await call("/stop", jsonBody({})); } catch (e) { /* ignore */ }
        stopPlayer();
      }, []);

      const statusText = live.playing
        ? "播放中" + (live.total ? "（" + live.current + "/" + live.total + "）" : "")
        : "空闲";

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "语言表达"),
          h("span", { className: "dsh-golem-region__badge" + (live.playing ? " is-live" : " is-off") }, statusText)
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-lang-tabs" },
            [["overview", "概览"], ["settings", "设置"]].map(([key, label]) =>
              h("button", {
                key, type: "button",
                className: "dsh-golem-lang-tab" + (tab === key ? " is-on" : ""),
                onClick: () => setTab(key),
              }, label))),
          error ? h("div", { className: "dsh-golem-lang-hint is-error" }, error) : null,
          live.error ? h("div", { className: "dsh-golem-lang-hint is-error" }, live.error) : null,
          tab === "overview" && h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("div", { className: "dsh-golem-lang-hint" }, "按标点切句：第一句合成完先播，后面的边播边合成。用户说话时自动停。"),
            h("div", { className: "dsh-golem-lang-row" },
              h("input", {
                className: "dsh-golem-lang-input", style: { flex: "1 1 240px" },
                value: testText,
                onChange: (e) => setTestText(e.target.value),
                onKeyDown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); speakTest(); } },
              }),
              h("button", { className: "dsh-golem-lang-btn is-primary", disabled: busy || !testText.trim(), onClick: speakTest }, "试听"),
              h("button", { className: "dsh-golem-lang-btn", disabled: !live.playing, onClick: stopNow }, "停止")
            ),
            h("div", { className: "dsh-golem-lang-hint" },
              "输出：" + (live.playing ? "第 " + live.current + "/" + live.total + " 句" : "空闲") +
              " · 音色 " + ((cfg && cfg.voice) || "默认") +
              " · 本地 VITS：" + ((state && state.tts && state.tts.vits && state.tts.vits.phase) || "未启动")),
            h("div", { className: "dsh-golem-lang-hint" }, "浏览器可能拦截无交互的自动播放；如果听不到声音，点一下页面再试。")
          ),
          tab === "settings" && h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("div", { className: "dsh-golem-lang-row" },
              h("label", { className: "dsh-golem-lang-field" }, "音色",
                h("select", {
                  className: "dsh-golem-lang-select",
                  value: (cfg && cfg.voice) || "edge/zh-CN-XiaoyiNeural",
                  onChange: (e) => patch({ voice: e.target.value }),
                },
                  voices.map((provider) => h("optgroup", { key: provider.id, label: provider.name },
                    (provider.voices || []).map((voice) => h("option", { key: voice.id, value: voice.id },
                      voice.name + (voice.tag ? " \u00b7 " + voice.tag : "")))))
                )),
              h("label", { className: "dsh-golem-lang-field" }, "语速",
                h("select", {
                  className: "dsh-golem-lang-select",
                  value: (cfg && cfg.rate) || "+0%",
                  onChange: (e) => patch({ rate: e.target.value }),
                }, RATES.map((rate) => h("option", { key: rate, value: rate }, rate)))),
              h("label", { className: "dsh-golem-lang-field" }, "音量",
                h("input", {
                  type: "range", min: 0, max: 1, step: 0.05,
                  className: "dsh-golem-lang-input", style: { width: 90 },
                  value: cfg && typeof cfg.volume === "number" ? cfg.volume : 1,
                  onChange: (e) => patch({ volume: Number(e.target.value) }),
                }))
            ),
            h("div", { className: "dsh-golem-lang-hint" }, "合成内置（Edge / DeepSeek / 本地 VITS），不依赖桌宠；播放器在后台模块里，离开设置页也会继续。")
          )
        )
      );
    }

    function apply(ctx) {
      // 模块级连接：页面一加载就开始接 say 事件，不依赖面板是否打开。
      ensureEvents();
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "language",
        priority: 0,
        order: 40,
        label: () => "语言表达",
      }, () => h(LanguagePanel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

window.__ModuleLoader__.load({
  id: "dsh-golem-cognition",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback, useRef } = react;

    const STYLE_ID = "dsh-golem-cognition-style";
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
.dsh-golem-cog-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-cog-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); background: var(--dsw-alias-bg-primary, #fff); color: inherit; cursor: pointer; }
.dsh-golem-cog-btn:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-cog-btn.is-primary { background: var(--dsw-alias-accent, #3370ff); border-color: transparent; color: #fff; }
.dsh-golem-cog-btn.is-danger { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-cog-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-cog-input, .dsh-golem-cog-select { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-cog-textarea { width: 100%; box-sizing: border-box; min-height: 90px; resize: vertical; padding: 8px 10px; font: inherit; font-size: 12px; line-height: 18px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-cog-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-cog-hint.is-error { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-cog-field { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-cog-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1, #f0f1f3); }
.dsh-golem-cog-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary, #646a73); cursor: pointer; }
.dsh-golem-cog-tab.is-on { color: var(--dsw-alias-accent, #3370ff); border-bottom-color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-cog-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow: auto; }
.dsh-golem-cog-item { border: 1px solid var(--dsw-alias-border-l1, #f0f1f3); border-radius: 8px; padding: 7px 9px; display: flex; flex-direction: column; gap: 4px; }
.dsh-golem-cog-item__head { display: flex; gap: 8px; align-items: center; font-size: 11px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-cog-item__text { font-size: 12px; line-height: 18px; word-break: break-word; }
.dsh-golem-cog-item__actions { display: flex; gap: 6px; }
.dsh-golem-cog-sep { height: 1px; background: var(--dsw-alias-border-l1, #f0f1f3); }
.dsh-golem-cog-pill { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--dsw-alias-fill-secondary, #f2f3f5); }
.dsh-golem-cog-grid { display: flex; flex-direction: column; gap: 10px; }
.dsh-golem-cog-switch { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); cursor: pointer; user-select: none; }
.dsh-golem-cog-switch input { display: none; }
.dsh-golem-cog-switch i { width: 30px; height: 18px; border-radius: 9px; background: #c9cdd4; position: relative; transition: background .15s; flex: 0 0 auto; }
.dsh-golem-cog-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-cog-switch input:checked + i { background: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-cog-switch input:checked + i::after { left: 14px; }
.dsh-golem-cog-slider { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-cog-slider span { flex: 0 0 96px; }
.dsh-golem-cog-slider input[type="range"] { flex: 1 1 auto; accent-color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-cog-slider b { flex: 0 0 64px; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-cognition/api";
    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    const TABS = [
      ["strategy", "策略"],
      ["memory", "记忆"],
      ["experience", "经验"],
      ["hotwords", "热词"],
      ["state", "状态"],
      ["muse", "想法"],
      ["external", "对外策略"],
      ["debug", "调试"],
    ];
    const KIND_LABELS = {
      fact: "事实",
      preference: "偏好",
      relationship: "关系",
      event: "事件",
      procedure: "做法/经验",
      commitment: "承诺",
      episode: "情景",
      task: "任务",
    };
    const SUBJECT_LABELS = { user: "关于我", golem: "关于她", shared: "共同" };
    const SOURCE_LABELS = {
      user: "用户",
      llm: "自动抽取",
      reflection: "反思",
      manual: "手动",
      system: "系统",
    };
    const EMOTION_OPTIONS = ["开心", "平静", "好奇", "焦虑", "难过", "生气", "疲惫", "害羞", "撒娇"];
    const EMOTION_VALENCE = { 开心: 1, 平静: 0, 好奇: 0.3, 焦虑: -0.5, 难过: -0.7, 生气: -0.6, 疲惫: -0.2, 害羞: 0.2, 撒娇: 0.5 };
    const EMOTION_AROUSAL = { 开心: 0.7, 平静: 0.3, 好奇: 0.6, 焦虑: 0.8, 难过: 0.4, 生气: 0.8, 疲惫: 0.2, 害羞: 0.5, 撒娇: 0.6 };

    function Switch({ label, checked, onChange }) {
      return h("label", { className: "dsh-golem-cog-switch" },
        h("input", { type: "checkbox", checked: !!checked, onChange: (e) => onChange(e.target.checked) }),
        h("i", null),
        label);
    }

    function Slider({ label, value, min, max, step, onChange, format }) {
      return h("label", { className: "dsh-golem-cog-slider" },
        h("span", null, label),
        h("input", {
          type: "range", min, max, step,
          value: typeof value === "number" ? value : Number(min),
          onChange: (e) => onChange(Number(e.target.value)),
        }),
        h("b", null, format ? format(value) : String(value)));
    }

    function CognitionPanel() {
      const [data, setData] = useState(null);
      const [memory, setMemory] = useState([]);
      const [experience, setExperience] = useState([]);
      const [hotwords, setHotwords] = useState([]);
      const [hotMeta, setHotMeta] = useState(null);
      const [newWord, setNewWord] = useState({ text: "", kind: "term", weight: 1 });
      const [importText, setImportText] = useState("");
      const [tab, setTab] = useState("strategy");
      const [draft, setDraft] = useState(null);
      const [dirty, setDirty] = useState(false);
      const [savedAt, setSavedAt] = useState(0);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const [providers, setProviders] = useState([]);
      const [museData, setMuseData] = useState(null);
      const [apiProvider, setApiProvider] = useState("");
      const [apiEnv, setApiEnv] = useState("");
      const [apiKey, setApiKey] = useState("");
      const [savingKey, setSavingKey] = useState(false);
      const [newMem, setNewMem] = useState({ kind: "fact", tier: "temporary", subject: "user", text: "" });
      const [memLayer, setMemLayer] = useState("all");
      const [memSubject, setMemSubject] = useState("all");
      const [memQuery, setMemQuery] = useState("");
      const [stateDraft, setStateDraft] = useState({ energy: 0.7, focus: 0.6, mood: 0 });
      const [emotionDraft, setEmotionDraft] = useState({ label: "平静", intensity: 0.3, cause: "" });
      const [newExp, setNewExp] = useState({ situation: "", lesson: "", confidence: 0.7 });

      const draftRef = useRef(null);
      const dirtyRef = useRef(false);
      const timerRef = useRef(null);
      const stateEditingRef = useRef(false);

      const cfg = (data && data.config) || null;
      const d = draft || cfg || {};

      const refresh = useCallback(async () => {
        try {
          const [s, m, e, hot, catalog, muse] = await Promise.all([
            call("/state"),
            call("/memory").catch(() => ({ items: [] })),
            call("/experience").catch(() => ({ items: [] })),
            call("/hotwords").catch(() => ({ hotwords: [], meta: null })),
            call("/models").catch(() => ({ providers: [] })),
            call("/muse").catch(() => null),
          ]);
          setData(s);
          setMemory(m.items || []);
          setExperience(e.items || []);
          setHotwords(hot.hotwords || []);
          setHotMeta(hot.meta || null);
          setProviders((catalog && catalog.providers) || []);
          setMuseData(muse);
          const liveState = s.state || {};
          if (!stateEditingRef.current) {
            setStateDraft({
              energy: Number(liveState.energy ?? 0.7),
              focus: Number(liveState.focus ?? 0.6),
              mood: Number(liveState.mood ?? 0),
            });
            const liveEmotion = liveState.emotion || {};
            setEmotionDraft({
              label: liveEmotion.label || "平静",
              intensity: Number(liveEmotion.intensity ?? 0.3),
              cause: liveEmotion.cause || "",
            });
          }
          if (!dirtyRef.current) {
            draftRef.current = { ...(s.config || {}) };
            setDraft({ ...(s.config || {}) });
          }
          setError(null);
        } catch (e) {
          setError(msgOf(e));
        }
      }, []);

      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 6000);
        return () => clearInterval(timer);
      }, [refresh]);

      useEffect(() => () => clearTimeout(timerRef.current), []);

      const commit = useCallback(async (next) => {
        setBusy(true);
        try {
          const out = await call("/config", jsonBody(next));
          setData((prev) => ({ ...(prev || {}), config: out.config }));
          // 只有这次提交仍是最新草稿时才回写，避免覆盖用户刚改的下一项
          if (draftRef.current === next) {
            draftRef.current = out.config;
            setDraft(out.config);
            dirtyRef.current = false;
            setDirty(false);
          }
          setSavedAt(Date.now());
        } catch (e) {
          setError("保存失败：" + msgOf(e));
        } finally {
          setBusy(false);
        }
      }, []);

      const setField = useCallback((key, value) => {
        const next = { ...(draftRef.current || {}), [key]: value };
        draftRef.current = next;
        setDraft(next);
        dirtyRef.current = true;
        setDirty(true);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => { void commit(next); }, 450);
      }, [commit]);

      const modelsFor = useCallback((providerId) => {
        const entry = providers.find((item) => item.id === providerId);
        return entry ? entry.models || [] : [];
      }, [providers]);

      const pickProvider = useCallback((key, providerId) => {
        setField(key, providerId);
        const modelKey = key === "quickProvider" ? "quickModel" : key === "deepProvider" ? "deepModel" : "model";
        const currentModel = draftRef.current?.[modelKey] || "";
        const exists = modelsFor(providerId).some((model) => model.id === currentModel);
        if (providerId && !exists && currentModel) setField(modelKey, "");
      }, [modelsFor, setField]);

      useEffect(() => {
        if (apiProvider) return;
        const first = providers.find((item) => item.authEnv) || providers[0];
        if (first) setApiProvider(first.id);
      }, [providers, apiProvider]);

      useEffect(() => {
        if (apiEnv) return;
        const entry = providers.find((item) => item.id === apiProvider);
        if (entry?.authEnv) setApiEnv(entry.authEnv);
      }, [providers, apiProvider, apiEnv]);

      const apiEntry = providers.find((item) => item.id === apiProvider) || null;

      const saveKey = useCallback(async () => {
        if (!apiEntry || !apiKey.trim() || !apiEnv.trim()) return;
        setSavingKey(true);
        try {
          const out = await call("/credential", jsonBody({ provider: apiEntry.id, env: apiEnv.trim(), value: apiKey.trim() }));
          if (out.providers) setProviders(out.providers);
          setApiKey("");
        } catch (e) {
          setError("保存 API Key 失败：" + msgOf(e));
        } finally {
          setSavingKey(false);
        }
      }, [apiEntry, apiEnv, apiKey]);

      const clearKey = useCallback(async () => {
        if (!apiEntry || !apiEnv.trim()) return;
        setSavingKey(true);
        try {
          const out = await call("/credential", { ...jsonBody({ provider: apiEntry.id, env: apiEnv.trim() }), method: "DELETE" });
          if (out.providers) setProviders(out.providers);
        } catch (e) {
          setError("清除 API Key 失败：" + msgOf(e));
        } finally {
          setSavingKey(false);
        }
      }, [apiEntry, apiEnv]);

      const addMemory = useCallback(async () => {
        if (!newMem.text.trim()) return;
        setBusy(true);
        try {
          await call("/memory", jsonBody({ kind: newMem.kind, tier: newMem.tier, subject: newMem.subject, text: newMem.text }));
          setNewMem({ kind: newMem.kind, tier: newMem.tier, subject: newMem.subject, text: "" });
          await refresh();
        } catch (e) {
          setError("添加失败：" + msgOf(e));
        } finally {
          setBusy(false);
        }
      }, [newMem, refresh]);

      const addExperience = useCallback(async () => {
        if (!newExp.lesson.trim()) return;
        setBusy(true);
        try {
          await call("/experience", jsonBody({
            situation: newExp.situation,
            lesson: newExp.lesson,
            confidence: Number(newExp.confidence) || 0.7,
          }));
          setNewExp({ situation: "", lesson: "", confidence: newExp.confidence });
          await refresh();
        } catch (e) {
          setError("添加失败：" + msgOf(e));
        } finally {
          setBusy(false);
        }
      }, [newExp, refresh]);

      const removeMemory = useCallback(async (id) => {
        setBusy(true);
        try { await call("/memory/" + encodeURIComponent(id), { method: "DELETE" }); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      }, [refresh]);

      const pinMemory = useCallback(async (id, pinned) => {
        try { await call("/memory/" + encodeURIComponent(id) + "/pin", jsonBody({ pinned })); await refresh(); }
        catch (e) { setError(msgOf(e)); }
      }, [refresh]);

      const tierMemory = useCallback(async (id, tier) => {
        try { await call("/memory/" + encodeURIComponent(id) + "/tier", jsonBody({ tier })); await refresh(); }
        catch (e) { setError(msgOf(e)); }
      }, [refresh]);

      const removeExperience = useCallback(async (id) => {
        setBusy(true);
        try { await call("/experience/" + encodeURIComponent(id), { method: "DELETE" }); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      }, [refresh]);

      const runForget = useCallback(async () => {
        setBusy(true);
        try { await call("/forget", jsonBody({})); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      }, [refresh]);

      const route = data && data.metrics ? data.metrics.routes : null;
      const lastTurn = (data && data.metrics && data.metrics.lastTurn) || null;
      const status = data && data.pendingDeep ? "待深入" : (lastTurn ? lastTurn.route : "待机");

      const fmtSec = (v) => Math.round(Number(v) / 1000) + "s";
      const fmtPct = (v) => Math.round(Number(v) * 100) + "%";
      const fmtNum = (digits) => (v) => Number(v).toFixed(digits);
      const setStable = (patch) => setField("stable", { ...(draftRef.current?.stable || {}), ...patch });
      const setPriority = (key, value) => setField("stable", {
        ...(draftRef.current?.stable || {}),
        priorities: { ...(draftRef.current?.stable?.priorities || {}), [key]: value },
      });
      const stable = d.stable || {};
      const priorities = stable.priorities || {};

      const strategyTab = h("div", { className: "dsh-golem-cog-grid" },
        h("textarea", {
          className: "dsh-golem-cog-textarea",
          value: d.persona ?? "",
          placeholder: "人格 / 系统提示词…",
          onChange: (e) => setField("persona", e.target.value),
        }),
        h("div", { className: "dsh-golem-cog-row" },
          h("label", { className: "dsh-golem-cog-field" }, "兜底服务商",
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 190 },
              value: d.provider ?? "", onChange: (e) => pickProvider("provider", e.target.value),
            },
              h("option", { value: "" }, "跟随当前"),
              providers.map((item) => h("option", { key: item.id, value: item.id }, item.name)))),
          h("label", { className: "dsh-golem-cog-field" }, "兜底模型",
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 210 },
              value: d.model ?? "", disabled: !d.provider, onChange: (e) => setField("model", e.target.value),
            },
              h("option", { value: "" }, "默认"),
              modelsFor(d.provider).map((model) => h("option", { key: model.id, value: model.id }, model.name)))),
          h("button", {
            className: "dsh-golem-cog-btn",
            onClick: () => { dirtyRef.current = false; setDirty(false); void refresh(); },
          }, "重新载入")
        ),
        h("div", { className: "dsh-golem-cog-hint" }, "模型路由（自动按快答/深度切换；留空 = 跟随当前对话）"),
        h("div", { className: "dsh-golem-cog-row" },
          h(Switch, { label: "自动换模型", checked: d.modelMode !== "fixed", onChange: (v) => setField("modelMode", v ? "auto" : "fixed") }),
          h(Switch, { label: "硬问题也用深度模型", checked: d.smartSwitch !== false, onChange: (v) => setField("smartSwitch", v) }),
          h("span", { className: "dsh-golem-cog-hint" },
            "当前：" + ((data && data.models && data.models.current && (data.models.current.provider + "/" + data.models.current.model)) || "未选择"))
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("label", { className: "dsh-golem-cog-field" }, "快答",
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 170 },
              value: d.quickProvider ?? "", onChange: (e) => pickProvider("quickProvider", e.target.value),
            },
              h("option", { value: "" }, "跟随当前"),
              providers.map((item) => h("option", { key: item.id, value: item.id }, item.name))),
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 190 },
              value: d.quickModel ?? "", disabled: !d.quickProvider,
              onChange: (e) => setField("quickModel", e.target.value),
            },
              h("option", { value: "" }, "默认"),
              modelsFor(d.quickProvider).map((model) => h("option", { key: model.id, value: model.id }, model.name)))),
          h("label", { className: "dsh-golem-cog-field" }, "深度",
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 170 },
              value: d.deepProvider ?? "", onChange: (e) => pickProvider("deepProvider", e.target.value),
            },
              h("option", { value: "" }, "跟随当前"),
              providers.map((item) => h("option", { key: item.id, value: item.id }, item.name))),
            h("select", {
              className: "dsh-golem-cog-select", style: { maxWidth: 190 },
              value: d.deepModel ?? "", disabled: !d.deepProvider,
              onChange: (e) => setField("deepModel", e.target.value),
            },
              h("option", { value: "" }, "默认"),
              modelsFor(d.deepProvider).map((model) => h("option", { key: model.id, value: model.id }, model.name))))
        ),
        h("div", { className: "dsh-golem-cog-hint" }, "API Key（按服务商保存，密钥不会回显；没有可写凭据的服务商请到 DSH 设置里配置）"),
        h("div", { className: "dsh-golem-cog-row" },
          h("select", {
            className: "dsh-golem-cog-select", style: { maxWidth: 180 },
            value: apiProvider,
            onChange: (e) => {
              const id = e.target.value;
              setApiProvider(id);
              setApiEnv(providers.find((item) => item.id === id)?.authEnv || "");
            },
          },
            providers.map((item) => h("option", { key: item.id, value: item.id }, item.name))),
          h("input", {
            className: "dsh-golem-cog-input", style: { width: 190 },
            value: apiEnv, placeholder: "环境变量名，如 DEEPSEEK_API_KEY",
            onChange: (e) => setApiEnv(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "")),
          }),
          h("input", {
            type: "password", className: "dsh-golem-cog-input", style: { width: 200 },
            value: apiKey, disabled: !apiEnv,
            placeholder: "API Key",
            onChange: (e) => setApiKey(e.target.value),
            onKeyDown: (e) => { if (e.key === "Enter") saveKey(); },
          }),
          h("button", { className: "dsh-golem-cog-btn is-primary", disabled: savingKey || !apiKey.trim() || !apiEnv, onClick: saveKey }, "保存"),
          h("button", { className: "dsh-golem-cog-btn", disabled: savingKey || !apiEnv, onClick: clearKey }, "清除"),
          h("span", { className: "dsh-golem-cog-hint" },
            apiEntry?.auth?.configured && apiEntry.authEnv === apiEnv
              ? "已配置" + (apiEntry.auth.masked ? "：" + apiEntry.auth.masked : "")
              : (apiEnv ? "未确认" : "先填环境变量名"))
        ),
        apiEntry?.error ? h("div", { className: "dsh-golem-cog-hint is-error" }, "模型列表加载失败：" + apiEntry.error) : null,
        h("div", { className: "dsh-golem-cog-row" },
          h(Switch, { label: "朗读回答", checked: d.speak !== false, onChange: (v) => setField("speak", v) }),
          h(Switch, { label: "深度策略", checked: d.deepEnabled !== false, onChange: (v) => setField("deepEnabled", v) }),
          h(Switch, { label: "快答后追问深入", checked: d.offerDeep !== false, onChange: (v) => setField("offerDeep", v) }),
          h(Switch, { label: "回应系统声音", checked: !!d.respondToSystem, onChange: (v) => setField("respondToSystem", v) })
        ),
        h("div", { className: "dsh-golem-cog-hint" }, "用户设定（稳定偏好 / 红线：只由你改，不自动变）"),
        h("div", { className: "dsh-golem-cog-row" },
          h("label", { className: "dsh-golem-cog-field" }, "称呼",
            h("input", {
              className: "dsh-golem-cog-input", style: { width: 120 },
              value: stable.name ?? "", placeholder: "怎么称呼你",
              onChange: (e) => setStable({ name: e.target.value }),
            })),
          h("label", { className: "dsh-golem-cog-field" }, "风格",
            h("input", {
              className: "dsh-golem-cog-input", style: { width: 210 },
              value: stable.style ?? "", placeholder: "短句、口语，一两句",
              onChange: (e) => setStable({ style: e.target.value }),
            }))
        ),
        h("textarea", {
          className: "dsh-golem-cog-textarea", style: { minHeight: 52 },
          value: (stable.taboos || []).join("\n"),
          placeholder: "禁忌（一行一条，例如：别提体重）",
          onChange: (e) => setStable({ taboos: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) }),
        }),
        h(Slider, {
          label: "安全权重", value: typeof priorities.safety === "number" ? priorities.safety : 1,
          min: 0, max: 1, step: 0.05, onChange: (v) => setPriority("safety", v), format: fmtNum(2),
        }),
        h(Slider, {
          label: "准确权重", value: typeof priorities.accuracy === "number" ? priorities.accuracy : 1,
          min: 0, max: 1, step: 0.05, onChange: (v) => setPriority("accuracy", v), format: fmtNum(2),
        }),
        h(Slider, {
          label: "速度权重", value: typeof priorities.speed === "number" ? priorities.speed : 0.6,
          min: 0, max: 1, step: 0.05, onChange: (v) => setPriority("speed", v), format: fmtNum(2),
        }),
        h(Slider, {
          label: "成本权重", value: typeof priorities.cost === "number" ? priorities.cost : 0.3,
          min: 0, max: 1, step: 0.05, onChange: (v) => setPriority("cost", v), format: fmtNum(2),
        }),
        h(Slider, {
          label: "温度", value: typeof d.temperature === "number" ? d.temperature : 0.8,
          min: 0, max: 2, step: 0.1, onChange: (v) => setField("temperature", v), format: fmtNum(1),
        }),
        h(Slider, {
          label: "快答门槛", value: typeof d.routeThreshold === "number" ? d.routeThreshold : 0.7,
          min: 0.3, max: 0.95, step: 0.05, onChange: (v) => setField("routeThreshold", v), format: fmtPct,
        }),
        h(Slider, {
          label: "深度预算", value: typeof d.deepBudgetMs === "number" ? d.deepBudgetMs : 20000,
          min: 5000, max: 60000, step: 1000, onChange: (v) => setField("deepBudgetMs", v), format: fmtSec,
        }),
        h("div", { className: "dsh-golem-cog-hint" },
          dirty ? "保存中…" : (savedAt ? "已保存 · " + new Date(savedAt).toLocaleTimeString() : "改动会自动保存")),
        h("div", { className: "dsh-golem-cog-hint" },
          "快答不达标时会先给一句快的，并问你要不要深入；你回“好/要/深入”才会走深度规划。")
      );

      const externalTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        h("div", { className: "dsh-golem-cog-hint" }, "对外策略决定和谁聊、用什么方式聊、要不要回、什么时候停。"),
        (data && data.externalTasks || []).length
          ? h("div", { className: "dsh-golem-cog-hint" },
              "运行中：" + (data.externalTasks || []).map((task) => (task.platform || "?") + " · " + (task.status || "running")).join(" / "))
          : h("div", { className: "dsh-golem-cog-hint" }, "当前没有对外任务。"),
        h("div", { className: "dsh-golem-cog-row", style: { justifyContent: "space-between" } },
          h("strong", { style: { fontSize: 12 } }, "对外聊天"),
          h(Switch, { label: "不限轮次", checked: d.doubaoUnlimited === true, onChange: (v) => setField("doubaoUnlimited", v) })
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h(Switch, { label: "静默（不复述回复）", checked: d.externalSilent !== false, onChange: (v) => setField("externalSilent", v) }),
          h(Switch, { label: "回复前判断", checked: d.externalThink !== false, onChange: (v) => setField("externalThink", v) })
        ),
        h(Slider, {
          label: "对外聊天轮次", value: typeof d.doubaoTurns === "number" ? d.doubaoTurns : 3,
          min: 1, max: 20, step: 1, onChange: (v) => setField("doubaoTurns", v), format: (v) => v + " 轮",
        }),
        h(Slider, {
          label: "对外最长时长", value: typeof d.doubaoMaxMinutes === "number" ? d.doubaoMaxMinutes : 30,
          min: 1, max: 120, step: 1, onChange: (v) => setField("doubaoMaxMinutes", v), format: (v) => v + " 分钟",
        }),
        h(Slider, {
          label: "等待观察", value: typeof d.externalWaitMs === "number" ? Math.round(d.externalWaitMs / 1000) : 15,
          min: 3, max: 60, step: 1, onChange: (v) => setField("externalWaitMs", v * 1000), format: (v) => v + " 秒",
        }),
        h(Slider, {
          label: "回复前停顿", value: typeof d.externalReplyDelayMs === "number" ? Math.round(d.externalReplyDelayMs / 1000) : 2,
          min: 0, max: 10, step: 1, onChange: (v) => setField("externalReplyDelayMs", v * 1000), format: (v) => v + " 秒",
        }),
        h(Slider, {
          label: "轮次间隔", value: typeof d.externalTurnGapMs === "number" ? Math.round(d.externalTurnGapMs / 1000) : 3,
          min: 0, max: 15, step: 1, onChange: (v) => setField("externalTurnGapMs", v * 1000), format: (v) => v + " 秒",
        }),
        h("div", { className: "dsh-golem-cog-row" },
          h("span", { className: "dsh-golem-cog-hint" }, "聊天模式"),
          h("select", {
            className: "dsh-golem-cog-select",
            value: d.externalMode || "auto",
            onChange: (e) => setField("externalMode", e.target.value),
          },
            [["auto", "自动（后台优先）"], ["background", "后台"], ["foreground", "前台"], ["assist", "辅助"]]
              .map(([value, label]) => h("option", { key: value, value }, label))),
          h(Switch, { label: "允许前台 UI 兜底", checked: d.externalAllowUi === true, onChange: (v) => setField("externalAllowUi", v) })
        ),
        h("div", { className: "dsh-golem-cog-hint" }, "后台只走 CDP / API / MCP；前台或辅助模式才允许占用桌面。")
      );

      const layerMeta = [
        ["fixed", "固定层"],
        ["consolidated", "巩固层"],
        ["temporary", "临时层"],
      ];
      const tierOf = (item) => item.pinned ? "fixed" : (item.tier || "temporary");
      const activeMemory = memory.filter((item) => !item.invalidAt);
      const memCounts = Object.fromEntries(layerMeta.map(([key]) => [key, activeMemory.filter((item) => tierOf(item) === key).length]));
      const memQueryText = memQuery.trim().toLowerCase();
      const shownMemory = activeMemory.filter((item) => {
        if (memSubject !== "all" && (item.subject || "user") !== memSubject) return false
        const tier = tierOf(item);
        if (memLayer !== "all" && tier !== memLayer) return false;
        if (!memQueryText) return true;
        return (item.text + " " + (item.key || "") + " " + (item.tags || []).join(" ")).toLowerCase().includes(memQueryText);
      });

      const memoryTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        h("div", { className: "dsh-golem-cog-row" },
          [["all", "全部主体"], ["user", "关于我"], ["golem", "关于她"], ["shared", "共同"]].map(([key, label]) =>
            h("button", {
              key, className: "dsh-golem-cog-btn" + (memSubject === key ? " is-primary" : ""),
              onClick: () => setMemSubject(key),
            }, label))
        ),
        h("div", { className: "dsh-golem-cog-row" },
          layerMeta.map(([key, label]) => h("button", {
            key, className: "dsh-golem-cog-btn" + (memLayer === key ? " is-primary" : ""),
            onClick: () => setMemLayer(memLayer === key ? "all" : key),
          }, label + " " + memCounts[key])),
          h("button", { className: "dsh-golem-cog-btn" + (memLayer === "all" ? " is-primary" : ""), onClick: () => setMemLayer("all") }, "全部 " + activeMemory.length),
          h("input", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 180px" }, placeholder: "搜索记忆…",
            value: memQuery, onChange: (e) => setMemQuery(e.target.value),
          })
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("select", { className: "dsh-golem-cog-select", value: newMem.kind, onChange: (e) => setNewMem({ ...newMem, kind: e.target.value }) },
            ["fact", "preference", "relationship", "event", "procedure", "commitment"].map((k) => h("option", { key: k, value: k }, KIND_LABELS[k] || k))),
          h("select", { className: "dsh-golem-cog-select", value: newMem.tier, onChange: (e) => setNewMem({ ...newMem, tier: e.target.value }) },
            layerMeta.map(([k, label]) => h("option", { key: k, value: k }, label))),
          h("select", { className: "dsh-golem-cog-select", value: newMem.subject, onChange: (e) => setNewMem({ ...newMem, subject: e.target.value }) },
            [["user", "关于我"], ["golem", "关于她"], ["shared", "共同"]].map(([k, label]) => h("option", { key: k, value: k }, label))),
          h("input", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 220px" },
            value: newMem.text, placeholder: "手动记一条…",
            onChange: (e) => setNewMem({ ...newMem, text: e.target.value }),
            onKeyDown: (e) => { if (e.key === "Enter") addMemory(); },
          }),
          h("button", { className: "dsh-golem-cog-btn is-primary", disabled: busy || !newMem.text.trim(), onClick: addMemory }, "添加"),
          h("button", { className: "dsh-golem-cog-btn", disabled: busy, onClick: runForget }, "执行遗忘")
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h(Slider, {
            label: "最近对话轮数", value: typeof d.memoryRounds === "number" ? d.memoryRounds : 10,
            min: 2, max: 20, step: 1, onChange: (v) => setField("memoryRounds", v), format: (v) => v + " 轮",
          }),
          h(Slider, {
            label: "临时保留", value: typeof d.memoryTtlDays === "number" ? d.memoryTtlDays : 90,
            min: 1, max: 90, step: 1, onChange: (v) => setField("memoryTtlDays", v), format: (v) => v + " 天",
          }),
          h(Slider, {
            label: "抽取空闲", value: typeof d.memoryIdleMs === "number" ? Math.round(d.memoryIdleMs / 1000) : 6,
            min: 2, max: 30, step: 1, onChange: (v) => setField("memoryIdleMs", v * 1000), format: (v) => v + " 秒",
          }),
          h(Switch, { label: "语义检索", checked: d.memorySemantic !== false, onChange: (v) => setField("memorySemantic", v) })
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h(Slider, {
            label: "检索 TopK", value: typeof d.retrievalTopK === "number" ? d.retrievalTopK : 4,
            min: 1, max: 8, step: 1, onChange: (v) => setField("retrievalTopK", v), format: (v) => v + " 条",
          }),
          h(Slider, {
            label: "经验保留", value: typeof d.experienceTtlDays === "number" ? d.experienceTtlDays : 180,
            min: 30, max: 365, step: 5, onChange: (v) => setField("experienceTtlDays", v), format: (v) => v + " 天",
          }),
          h(Switch, { label: "LLM 自动抽取", checked: d.memoryExtract !== false, onChange: (v) => setField("memoryExtract", v) }),
          h(Switch, { label: "自我记忆", checked: d.memorySelfExtract !== false, onChange: (v) => setField("memorySelfExtract", v) })
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("button", {
            className: "dsh-golem-cog-btn", disabled: busy,
            onClick: async () => {
              setBusy(true);
              try {
                const out = await call("/memory/export");
                const data = out.data || out;
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "golem-memory-" + new Date().toISOString().slice(0, 10) + ".json";
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              } catch (e) { setError("导出失败：" + msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "导出记忆"),
          h("label", { className: "dsh-golem-cog-btn", style: { textAlign: "center" } },
            "导入记忆",
            h("input", {
              type: "file", accept: ".json", style: { display: "none" },
              onChange: async (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                setBusy(true);
                try {
                  const parsed = JSON.parse(await file.text());
                  await call("/memory/import", jsonBody({ data: parsed.data || parsed }));
                  await refresh();
                  setError(null);
                  setSavedAt(Date.now());
                } catch (err) { setError("导入失败：" + msgOf(err)); }
                finally { setBusy(false); e.target.value = ""; }
              },
            })),
          h("span", { className: "dsh-golem-cog-hint" }, "固定 / 巩固 / 临时三层；失效旧记忆默认不显示")
        ),
        h("div", { className: "dsh-golem-cog-grid" },
          layerMeta.filter(([key]) => memLayer === "all" || key === memLayer).map(([key, label]) => h("div", { key },
            h("div", { className: "dsh-golem-cog-row", style: { justifyContent: "space-between" } },
              h("strong", { style: { fontSize: 12 } }, label),
              h("span", { className: "dsh-golem-cog-pill" }, shownMemory.filter((item) => tierOf(item) === key).length)
            ),
            shownMemory.filter((item) => tierOf(item) === key).length === 0
              ? h("div", { className: "dsh-golem-cog-hint" }, "这一层还是空的。")
              : h("div", { className: "dsh-golem-cog-list" },
                shownMemory.filter((item) => tierOf(item) === key).map((item) => h("div", { className: "dsh-golem-cog-item", key: item.id },
                  h("div", { className: "dsh-golem-cog-item__head" },
                    h("span", { className: "dsh-golem-cog-pill" }, SUBJECT_LABELS[item.subject || "user"] || "关于我"),
                    h("span", { className: "dsh-golem-cog-pill" }, KIND_LABELS[item.kind] || item.kind),
                    h("span", { className: "dsh-golem-cog-pill" }, SOURCE_LABELS[item.source] || item.source || "未知"),
                    h("span", null, "置信 " + Number(item.confidence || 0.8).toFixed(2)),
                    h("span", null, "用 " + (item.useCount || 0) + " 次"),
                    item.pinned ? h("span", { className: "dsh-golem-cog-pill" }, "固定") : null),
                  h("div", { className: "dsh-golem-cog-item__text" }, item.text),
                  h("div", { className: "dsh-golem-cog-hint" },
                    (item.key ? "key: " + item.key + " · " : "") +
                    (item.createdAt ? new Date(item.createdAt).toLocaleString() : "")),
                  h("div", { className: "dsh-golem-cog-item__actions" },
                    h("button", { className: "dsh-golem-cog-btn", onClick: () => pinMemory(item.id, !item.pinned) }, item.pinned ? "取消固定" : "固定"),
                    key !== "consolidated" ? h("button", { className: "dsh-golem-cog-btn", onClick: () => tierMemory(item.id, "consolidated") }, "巩固") : null,
                    key !== "temporary" ? h("button", { className: "dsh-golem-cog-btn", onClick: () => tierMemory(item.id, "temporary") }, "降临时") : null,
                    h("button", { className: "dsh-golem-cog-btn is-danger", onClick: () => removeMemory(item.id) }, "删除")))))
          ))
        )
      );

      const experienceTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 8 } },
        h("input", {
          className: "dsh-golem-cog-input", placeholder: "情境（可选）…", value: newExp.situation,
          onChange: (e) => setNewExp({ ...newExp, situation: e.target.value }),
        }),
        h("div", { className: "dsh-golem-cog-row" },
          h("input", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 220px" }, placeholder: "教训 / 经验…", value: newExp.lesson,
            onChange: (e) => setNewExp({ ...newExp, lesson: e.target.value }),
            onKeyDown: (e) => { if (e.key === "Enter") addExperience(); },
          }),
          h("label", { className: "dsh-golem-cog-field" }, "置信",
            h("input", {
              type: "number", min: 0, max: 1, step: 0.05, className: "dsh-golem-cog-input", style: { width: 64 },
              value: newExp.confidence, onChange: (e) => setNewExp({ ...newExp, confidence: Number(e.target.value) }),
            })),
          h("button", { className: "dsh-golem-cog-btn is-primary", disabled: busy || !newExp.lesson.trim(), onClick: addExperience }, "添加")
        ),
        h("div", { className: "dsh-golem-cog-list" },
          experience.length === 0
            ? h("div", { className: "dsh-golem-cog-hint" }, "经验为空。反思器官接入后会自动写入；现在可以手动加。")
            : experience.map((item) => h("div", { className: "dsh-golem-cog-item", key: item.id },
                h("div", { className: "dsh-golem-cog-item__head" },
                  h("span", { className: "dsh-golem-cog-pill" }, "经验"),
                  h("span", null, "用 " + (item.uses || 0) + " 次"),
                  h("span", null, "置信 " + Number(item.confidence || 0.7).toFixed(2))),
                h("div", { className: "dsh-golem-cog-item__text" },
                  (item.situation ? item.situation + " → " : "") + item.lesson),
                h("div", { className: "dsh-golem-cog-item__actions" },
                  h("button", { className: "dsh-golem-cog-btn is-danger", onClick: () => removeExperience(item.id) }, "删除")))))
      );

      const state = (data && data.state) || {};
      const emotion = state.emotion || { label: "平静", intensity: 0.3, cause: "" };
      const saveRuntimeState = async (patch) => {
        setBusy(true);
        try {
          await call("/state", jsonBody(patch));
          stateEditingRef.current = false;
          await refresh();
        } catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      };
      const stateTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        h("div", { className: "dsh-golem-cog-hint" }, "瞬时状态影响语气与长度，不参与事实判断。你可以直接调，调完会写回认知。"),
        h("div", { className: "dsh-golem-cog-hint" },
          "当前：" + (emotion.label || "平静") + "（强度 " + Number(emotion.intensity || 0).toFixed(2) + "）" +
          (emotion.cause ? " · " + emotion.cause : "")),
        [["能量", "energy"], ["专注", "focus"], ["心情", "mood"]].map(([label, key]) =>
          h("div", { className: "dsh-golem-cog-slider", key },
            h("span", null, label),
            h("input", {
              type: "range", min: 0, max: 1, step: 0.01,
              value: Number(stateDraft[key] ?? 0),
              onChange: (e) => { stateEditingRef.current = true; setStateDraft({ ...stateDraft, [key]: Number(e.target.value) }); },
            }),
            h("b", null, Number(stateDraft[key] ?? 0).toFixed(2)))),
        h("div", { className: "dsh-golem-cog-row" },
          h("span", { className: "dsh-golem-cog-hint" }, "情绪"),
          h("select", {
            className: "dsh-golem-cog-select", value: emotionDraft.label,
            onChange: (e) => { stateEditingRef.current = true; setEmotionDraft({ ...emotionDraft, label: e.target.value }); },
          }, EMOTION_OPTIONS.map((label) => h("option", { key: label, value: label }, label))),
          h("span", { className: "dsh-golem-cog-hint" }, "强度"),
          h("input", {
            type: "range", min: 0, max: 1, step: 0.01,
            value: Number(emotionDraft.intensity ?? 0.3),
            onChange: (e) => { stateEditingRef.current = true; setEmotionDraft({ ...emotionDraft, intensity: Number(e.target.value) }); },
          }),
          h("b", null, Number(emotionDraft.intensity ?? 0.3).toFixed(2))
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("input", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 240px" },
            placeholder: "原因，例如：被夸了 / 刚被纠正",
            value: emotionDraft.cause,
            onChange: (e) => { stateEditingRef.current = true; setEmotionDraft({ ...emotionDraft, cause: e.target.value }); },
          })
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("button", {
            className: "dsh-golem-cog-btn is-primary", disabled: busy,
            onClick: () => saveRuntimeState({
              ...stateDraft,
              emotion: {
                ...emotionDraft,
                valence: EMOTION_VALENCE[emotionDraft.label] ?? 0,
                arousal: EMOTION_AROUSAL[emotionDraft.label] ?? 0.3,
                updatedAt: Date.now(),
              },
            }),
          }, "保存状态"),
          h("button", {
            className: "dsh-golem-cog-btn", disabled: busy,
            onClick: () => saveRuntimeState({
              emotion: { label: "平静", intensity: 0.3, valence: 0, arousal: 0.3, cause: "", updatedAt: Date.now() },
            }),
          }, "冷静一下"),
          h("button", {
            className: "dsh-golem-cog-btn", disabled: busy,
            onClick: () => saveRuntimeState({
              energy: 0.7, mood: 0, focus: 0.6,
              emotion: { label: "平静", intensity: 0.3, valence: 0, arousal: 0.3, cause: "", updatedAt: Date.now() },
            }),
          }, "重置为默认")
        )
      );

      const museTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        h("div", { className: "dsh-golem-cog-row" },
          h(Switch, { label: "启用想法", checked: d.museEnabled !== false, onChange: (v) => setField("museEnabled", v) }),
          h(Switch, { label: "允许出声", checked: d.museVoice !== false, onChange: (v) => setField("museVoice", v) }),
          h(Switch, { label: "夜间免打扰（23–8）", checked: d.museQuiet !== false, onChange: (v) => setField("museQuiet", v) })
        ),
        h(Slider, {
          label: "每天最多", value: typeof d.museDailyMax === "number" ? d.museDailyMax : 4,
          min: 1, max: 30, step: 1, onChange: (v) => setField("museDailyMax", v), format: (v) => v + " 条",
        }),
        h(Slider, {
          label: "冷却时间", value: typeof d.museCooldownMs === "number" ? Math.round(d.museCooldownMs / 60000) : 60,
          min: 30, max: 90, step: 5, onChange: (v) => setField("museCooldownMs", v * 60000), format: (v) => v + " 分钟",
        }),
        h(Slider, {
          label: "最短空闲", value: typeof d.museMinIdleMs === "number" ? Math.round(d.museMinIdleMs / 60000) : 10,
          min: 5, max: 60, step: 5, onChange: (v) => setField("museMinIdleMs", v * 60000), format: (v) => v + " 分钟",
        }),
        h(Slider, {
          label: "触发概率", value: typeof d.museProbability === "number" ? Math.round(d.museProbability * 100) : 25,
          min: 5, max: 50, step: 5, onChange: (v) => setField("museProbability", v / 100), format: (v) => v + "%",
        }),
        h("div", { className: "dsh-golem-cog-row" },
          h("button", {
            className: "dsh-golem-cog-btn is-primary", disabled: busy,
            onClick: async () => {
              setBusy(true);
              try {
                const out = await call("/muse/test", jsonBody({}));
                await refresh();
                if (!out.ok) setError("这次没冒出来：" + (out.skipped || out.error || "未知原因"));
              } catch (e) { setError("生成想法失败：" + msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "现在想一个"),
          h("button", {
            className: "dsh-golem-cog-btn", disabled: busy,
            onClick: async () => {
              setBusy(true);
              try { await call("/muse/history", { method: "DELETE" }); await refresh(); }
              catch (e) { setError(msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "清空历史")
        ),
        h("div", { className: "dsh-golem-cog-hint" },
          "今日 " + ((museData && museData.metrics && museData.metrics.dailyCount) || 0) + " / " + (d.museDailyMax || 4) +
          " 条 · 概率倍率 " + ((museData && museData.metrics && museData.metrics.multiplier) || 1) +
          " · 连续被忽略 " + ((museData && museData.metrics && museData.metrics.ignoredStreak) || 0)),
        h("div", { className: "dsh-golem-cog-list" },
          ((museData && museData.thoughts) || []).length === 0
            ? h("div", { className: "dsh-golem-cog-hint" }, "还没有冒出过想法。")
            : ((museData && museData.thoughts) || []).map((item) => h("div", { className: "dsh-golem-cog-item", key: item.id },
                h("div", { className: "dsh-golem-cog-item__head" },
                  h("span", { className: "dsh-golem-cog-pill" }, item.kind),
                  h("span", null, new Date(item.at).toLocaleString()),
                  h("span", { className: "dsh-golem-cog-pill" },
                    item.status === "engaged" ? "被回应" : item.status === "ignored" ? "被忽略" : "待观察")),
                h("div", { className: "dsh-golem-cog-item__text" }, item.text))))
      );

      const hotAgeDays = hotMeta && hotMeta.updatedAt ? Math.floor((Date.now() - hotMeta.updatedAt) / 86400000) : null;
      const hotwordTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 8 } },
        h("div", { className: "dsh-golem-cog-hint" },
          "独立词库：" + hotwords.length + " 条" +
          (hotMeta && hotMeta.version ? " · 版本 " + hotMeta.version : "") +
          (hotMeta && hotMeta.source ? " · 来源 " + hotMeta.source : "") +
          "。热词会参与语音理解和行动规划，不混入记忆事实。"),
        h("div", { className: "dsh-golem-cog-row" },
          h("span", { className: "dsh-golem-cog-hint" }, "更新方式"),
          h("select", {
            className: "dsh-golem-cog-select",
            value: d.hotwordMode || "manual",
            onChange: (e) => setField("hotwordMode", e.target.value),
          },
            h("option", { value: "manual" }, "手动"),
            h("option", { value: "auto" }, "自动")),
          h("span", { className: "dsh-golem-cog-hint" }, "每天"),
          h("select", {
            className: "dsh-golem-cog-select",
            value: typeof d.hotwordAutoHour === "number" ? d.hotwordAutoHour : 3,
            onChange: (e) => setField("hotwordAutoHour", Number(e.target.value)),
          }, Array.from({ length: 24 }, (_, hour) => h("option", { key: hour, value: hour }, String(hour).padStart(2, "0") + ":00"))),
          h("span", { className: "dsh-golem-cog-hint" }, "保留"),
          h("select", {
            className: "dsh-golem-cog-select",
            value: typeof d.hotwordRetentionDays === "number" ? d.hotwordRetentionDays : 30,
            onChange: (e) => setField("hotwordRetentionDays", Number(e.target.value)),
          }, [7, 15, 30, 45].map((days) => h("option", { key: days, value: days }, days + " 天"))),
          h("button", {
            className: "dsh-golem-cog-btn is-primary", disabled: busy,
            onClick: async () => {
              setBusy(true);
              try {
                const out = await call("/hotwords/generate", jsonBody({ days: d.hotwordRetentionDays || 30 }));
                await refresh();
                setError(out.ok ? null : (out.error || "更新失败"));
              } catch (e) { setError("热词更新失败：" + msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "立即更新 " + (d.hotwordRetentionDays || 30) + " 天")
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("button", {
            className: "dsh-golem-cog-btn", disabled: busy,
            onClick: async () => {
              setBusy(true);
              try {
                const out = await call("/hotwords/cleanup", jsonBody({}));
                await refresh();
                setError(out.ok ? null : (out.error || "清理失败"));
              } catch (e) { setError("清理热词失败：" + msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "清理旧数据"),
          h("span", { className: "dsh-golem-cog-hint" }, "删除空词、超长词、带项目符号的旧数据，并去重。")
        ),
        h("div", { className: "dsh-golem-cog-hint" },
          "保留最近 " + (d.hotwordRetentionDays || 30) + " 天；立即更新会直接回填并合并。" +
          (d.hotwordLastRunAt ? " 上次：" + new Date(d.hotwordLastRunAt).toLocaleString() : " 还没更新过。") +
          (d.hotwordLastResult ? " · 新增 " + (d.hotwordLastResult.added || 0) + " · 过期 " + (d.hotwordLastResult.expired || 0) : "")),
        h("div", { className: "dsh-golem-cog-row" },
          h("input", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 160px" },
            value: newWord.text, placeholder: "加一个词：王睿卓 / 异客 / 豆包",
            onChange: (e) => setNewWord({ ...newWord, text: e.target.value }),
          }),
          h("select", {
            className: "dsh-golem-cog-input", value: newWord.kind,
            onChange: (e) => setNewWord({ ...newWord, kind: e.target.value }),
          },
            h("option", { value: "person" }, "人名"),
            h("option", { value: "song" }, "歌名"),
            h("option", { value: "app" }, "应用"),
            h("option", { value: "place" }, "地名"),
            h("option", { value: "brand" }, "品牌"),
            h("option", { value: "term" }, "普通词")
          ),
          h("input", {
            className: "dsh-golem-cog-input", type: "number", min: 0.1, max: 3, step: 0.1,
            style: { width: 70 }, value: newWord.weight,
            onChange: (e) => setNewWord({ ...newWord, weight: Number(e.target.value) }),
          }),
          h("button", {
            className: "dsh-golem-cog-btn is-primary", disabled: busy || !newWord.text.trim(),
            onClick: async () => {
              setBusy(true);
              try {
                await call("/hotwords", jsonBody({ text: newWord.text, kind: newWord.kind, weight: newWord.weight }));
                setNewWord({ text: "", kind: "term", weight: 1 });
                await refresh();
              } catch (e) { setError(msgOf(e)); }
              finally { setBusy(false); }
            },
          }, "添加")
        ),
        h("div", { className: "dsh-golem-cog-row" },
          h("textarea", {
            className: "dsh-golem-cog-input", style: { flex: "1 1 220px", minHeight: 48, fontFamily: "monospace" },
            value: importText, placeholder: "导入模式：每行一个词，或用逗号分隔",
            onChange: (e) => setImportText(e.target.value),
          }),
          h("div", { style: { display: "flex", flexDirection: "column", gap: 4 } },
            h("button", {
              className: "dsh-golem-cog-btn", disabled: busy || !importText.trim(),
              onClick: async () => {
                setBusy(true);
                try {
                  await call("/hotwords", jsonBody({ action: "import", text: importText, source: "manual" }));
                  setImportText("");
                  await refresh();
                } catch (e) { setError(msgOf(e)); }
                finally { setBusy(false); }
              },
            }, "导入文本"),
            h("label", { className: "dsh-golem-cog-btn", style: { textAlign: "center" } },
              "导入文件",
              h("input", {
                type: "file", accept: ".txt,.json", style: { display: "none" },
                onChange: async (e) => {
                  const file = e.target.files && e.target.files[0];
                  if (!file) return;
                  try {
                    const text = await file.text();
                    setImportText(text);
                    await call("/hotwords", jsonBody({ action: "import", text, source: file.name }));
                    await refresh();
                  } catch (err) { setError(msgOf(err)); }
                },
              })),
            h("button", {
              className: "dsh-golem-cog-btn", disabled: busy,
              onClick: async () => {
                setBusy(true);
                try { await call("/hotwords/extract", jsonBody({})); await refresh(); }
                catch (e) { setError("从记忆提取失败：" + msgOf(e)); }
                finally { setBusy(false); }
              },
            }, "从记忆提取")
          )
        ),
        h("div", { className: "dsh-golem-cog-list" },
          hotwords.length === 0
            ? h("div", { className: "dsh-golem-cog-hint" }, "还没有热词。")
            : hotwords.map((item) => h("div", { className: "dsh-golem-cog-item", key: item.id },
                h("div", { className: "dsh-golem-cog-item__head" },
                  h("span", { className: "dsh-golem-cog-pill" }, item.kind || "term"),
                  h("span", { className: "dsh-golem-cog-pill" }, item.source || "manual"),
                  h("span", null, "权重 " + Number(item.weight || 1).toFixed(1)),
                  h("label", { className: "dsh-golem-cog-switch", style: { marginLeft: "auto" } },
                    h("input", {
                      type: "checkbox", checked: item.enabled !== false,
                      onChange: async (e) => { await call("/hotwords", jsonBody({ action: "update", id: item.id, patch: { enabled: e.target.checked } })).catch((err) => setError(msgOf(err))); await refresh(); },
                    }),
                    h("i", null), "启用")),
                h("div", { style: { display: "flex", gap: 6, alignItems: "center" } },
                  h("input", {
                    className: "dsh-golem-cog-input", style: { flex: "1 1 140px" }, defaultValue: item.text,
                    onBlur: async (e) => { const text = e.target.value.trim(); if (text && text !== item.text) { await call("/hotwords", jsonBody({ action: "update", id: item.id, patch: { text } })).catch((err) => setError(msgOf(err))); await refresh(); } },
                  }),
                  h("input", {
                    className: "dsh-golem-cog-input", type: "number", min: 0.1, max: 3, step: 0.1, style: { width: 64 }, defaultValue: item.weight,
                    onBlur: async (e) => { await call("/hotwords", jsonBody({ action: "update", id: item.id, patch: { weight: Number(e.target.value) } })).catch((err) => setError(msgOf(err))); await refresh(); },
                  }),
                  h("button", {
                    className: "dsh-golem-cog-btn is-danger", disabled: busy,
                    onClick: async () => { await call("/hotwords?id=" + encodeURIComponent(item.id), { method: "DELETE" }).catch((e) => setError(msgOf(e))); await refresh(); },
                  }, "删除"))))),
        h("div", { className: "dsh-golem-cog-hint" },
          "识别到近音词时，认知会优先参考这些词；置信度低仍会先问。")
      );

      const debugTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 8 } },
        h("div", { className: "dsh-golem-cog-hint" },
          "轮次 " + ((data && data.metrics && data.metrics.turns) || 0) +
          " · 平均 " + ((data && data.metrics && data.metrics.avgLatencyMs) || 0) + "ms" +
          (route ? " · 快答 " + route.quick + " / 澄清 " + route.clarify + " / 深度 " + route.deep + " / 沉默 " + route.silence : "")),
        lastTurn
          ? h("div", { className: "dsh-golem-cog-item" },
              h("div", { className: "dsh-golem-cog-item__head" },
                h("span", { className: "dsh-golem-cog-pill" }, lastTurn.route),
                h("span", null, "score " + Number(lastTurn.score || 0).toFixed(2)),
                h("span", null, (lastTurn.reasons || []).join(", "))),
              h("div", { className: "dsh-golem-cog-item__text" }, "输入：" + lastTurn.text))
          : h("div", { className: "dsh-golem-cog-hint" }, "还没有轮次。"),
        h("div", { className: "dsh-golem-cog-hint" },
          "最近对话：" + ((data && data.recent && data.recent.length) ? data.recent.slice(-3).map((m) => m.role + ":" + m.text).join(" | ") : "无"))
      );

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "认知策略"),
          h("span", { className: "dsh-golem-region__badge" + (status === "deep" || status === "quick" ? " is-live" : "") }, status)
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          error ? h("div", { className: "dsh-golem-cog-hint is-error" }, error) : null,
          h("div", { className: "dsh-golem-cog-tabs" },
            TABS.map(([key, label]) => h("button", {
              key, type: "button",
              className: "dsh-golem-cog-tab" + (tab === key ? " is-on" : ""),
              onClick: () => setTab(key),
            }, label))),
          tab === "strategy" ? strategyTab : tab === "memory" ? memoryTab : tab === "experience" ? experienceTab : tab === "hotwords" ? hotwordTab : tab === "state" ? stateTab : tab === "muse" ? museTab : tab === "external" ? externalTab : debugTab,
          h("div", { className: "dsh-golem-cog-sep" }),
          h("div", { className: "dsh-golem-cog-hint" },
            "记忆 " + ((data && data.counts && data.counts.memory) || 0) +
            " 条 · 经验 " + ((data && data.counts && data.counts.experience) || 0) +
            " 条 · 热词 " + ((data && data.counts && data.counts.hotwords) || 0) +
            " 条 · 状态 精力 " + ((data && data.state && data.state.energy) || 0).toFixed?.(2))
        )
      );
    }

    function apply(ctx) {
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "cognition",
        priority: 0,
        order: 30,
        label: () => "认知策略",
      }, () => h(CognitionPanel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

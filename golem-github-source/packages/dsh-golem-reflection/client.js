window.__ModuleLoader__.load({
  id: "dsh-golem-reflection",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback, useRef } = react;

    const STYLE_ID = "dsh-golem-reflection-style";
    const CSS = `
.dsh-golem-region { border-bottom: 1px solid var(--dsw-alias-border-l2, #e5e6eb); }
.dsh-golem-region__head { box-sizing: border-box; cursor: pointer; width: 100%; text-align: left; background: transparent; border: none; font: inherit; color: var(--dsw-alias-label-primary, #1f2329); display: flex; align-items: center; gap: 8px; padding: 14px 4px; }
.dsh-golem-region__head:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-region__chev { width: 14px; font-size: 12px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-region__title { font-size: 15px; font-weight: 600; }
.dsh-golem-region__badge { margin-left: auto; font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--dsw-alias-fill-secondary, #f2f3f5); color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-region__badge.is-off { color: var(--dsw-alias-state-warning-primary, #ff7d00); }
.dsh-golem-region__badge.is-live { color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-region__body { padding: 2px 4px 18px 26px; display: flex; flex-direction: column; gap: 10px; }
.dsh-golem-ref-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-ref-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); background: var(--dsw-alias-bg-primary, #fff); color: inherit; cursor: pointer; }
.dsh-golem-ref-btn:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-ref-btn.is-primary { background: var(--dsw-alias-accent, #3370ff); border-color: transparent; color: #fff; }
.dsh-golem-ref-btn.is-danger { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-ref-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-ref-hint.is-error { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-ref-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow: auto; }
.dsh-golem-ref-item { border: 1px solid var(--dsw-alias-border-l1, #f0f1f3); border-radius: 8px; padding: 7px 9px; display: flex; flex-direction: column; gap: 4px; }
.dsh-golem-ref-item__head { display: flex; gap: 8px; align-items: center; font-size: 11px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-ref-item__text { font-size: 12px; line-height: 18px; word-break: break-word; }
.dsh-golem-ref-pill { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--dsw-alias-fill-secondary, #f2f3f5); }
.dsh-golem-ref-switch { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); cursor: pointer; user-select: none; }
.dsh-golem-ref-switch input { display: none; }
.dsh-golem-ref-switch i { width: 30px; height: 18px; border-radius: 9px; background: #c9cdd4; position: relative; transition: background .15s; flex: 0 0 auto; }
.dsh-golem-ref-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-ref-switch input:checked + i { background: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-ref-switch input:checked + i::after { left: 14px; }
.dsh-golem-ref-slider { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-ref-slider span { flex: 0 0 110px; }
.dsh-golem-ref-slider input[type="range"] { flex: 1 1 auto; accent-color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-ref-slider b { flex: 0 0 64px; text-align: right; font-variant-numeric: tabular-nums; }
.dsh-golem-ref-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1, #f0f1f3); }
.dsh-golem-ref-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary, #646a73); cursor: pointer; }
.dsh-golem-ref-tab.is-on { color: var(--dsw-alias-accent, #3370ff); border-bottom-color: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-ref-sep { height: 1px; background: var(--dsw-alias-border-l1, #f0f1f3); }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-reflection/api";
    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    function Switch({ label, checked, onChange }) {
      return h("label", { className: "dsh-golem-ref-switch" },
        h("input", { type: "checkbox", checked: !!checked, onChange: (e) => onChange(e.target.checked) }),
        h("i", null), label);
    }
    function Slider({ label, value, min, max, step, onChange, format }) {
      return h("label", { className: "dsh-golem-ref-slider" },
        h("span", null, label),
        h("input", { type: "range", min, max, step, value, onChange: (e) => onChange(Number(e.target.value)) }),
        h("b", null, format ? format(value) : String(value)));
    }

    const TABS = [["pending", "待确认"], ["outcomes", "已判定"], ["settings", "设置"]];

    function ReflectionPanel() {
      const [data, setData] = useState(null);
      const [tab, setTab] = useState("pending");
      const [draft, setDraft] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const dirtyRef = useRef(false);
      const timerRef = useRef(null);
      const draftRef = useRef(null);

      const cfg = (data && data.config) || null;
      const d = draft || cfg || {};

      const refresh = useCallback(async () => {
        try {
          const s = await call("/state");
          setData(s);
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
        const timer = setInterval(refresh, 8000);
        return () => clearInterval(timer);
      }, [refresh]);

      useEffect(() => () => clearTimeout(timerRef.current), []);

      const setField = useCallback((key, value) => {
        const next = { ...(draftRef.current || {}), [key]: value };
        draftRef.current = next;
        dirtyRef.current = true;
        setDraft(next);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(async () => {
          try {
            const out = await call("/config", jsonBody(next));
            dirtyRef.current = false;
            setDraft(out.config);
          } catch (e) { setError("保存失败：" + msgOf(e)); }
        }, 450);
      }, []);

      const act = useCallback(async (path) => {
        setBusy(true);
        try { await call(path, jsonBody({})); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      }, [refresh]);

      const pending = (data && data.pending) || [];
      const outcomes = (data && data.outcomes) || [];
      const metrics = (data && data.metrics) || {};

      const pendingTab = h("div", { className: "dsh-golem-ref-list" },
        pending.length === 0
          ? h("div", { className: "dsh-golem-ref-hint" }, "没有待确认的事实。")
          : pending.map((item) => h("div", { className: "dsh-golem-ref-item", key: item.id },
              h("div", { className: "dsh-golem-ref-item__head" },
                h("span", { className: "dsh-golem-ref-pill" }, item.reason || "事实"),
                h("span", null, new Date(item.at).toLocaleString())),
              h("div", { className: "dsh-golem-ref-item__text" }, item.fact),
              h("div", { className: "dsh-golem-ref-row" },
                h("button", { className: "dsh-golem-ref-btn is-primary", disabled: busy, onClick: () => act(`/pending/${item.id}/confirm`) }, "写入记忆"),
                h("button", { className: "dsh-golem-ref-btn", disabled: busy, onClick: () => act(`/pending/${item.id}/reject`) }, "忽略"))))
      );

      const outcomesTab = h("div", { className: "dsh-golem-ref-list" },
        outcomes.length === 0
          ? h("div", { className: "dsh-golem-ref-hint" }, "还没有判定。")
          : outcomes.slice().reverse().map((item) => h("div", { className: "dsh-golem-ref-item", key: item.id },
              h("div", { className: "dsh-golem-ref-item__head" },
                h("span", { className: "dsh-golem-ref-pill" }, item.outcome),
                item.written ? h("span", { className: "dsh-golem-ref-pill" }, "已写经验") : null,
                h("span", null, new Date(item.at).toLocaleTimeString())),
              h("div", { className: "dsh-golem-ref-item__text" },
                "你说：" + (item.userText || "—") + (item.nextText ? " → 下一句：" + item.nextText : "")),
              item.lesson ? h("div", { className: "dsh-golem-ref-hint" }, "经验：" + item.lesson) : null))
      );

      const settingsTab = h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        h("div", { className: "dsh-golem-ref-row" },
          h(Switch, { label: "自动写风格经验", checked: d.autoWriteStyle !== false, onChange: (v) => setField("autoWriteStyle", v) }),
          h(Switch, { label: "调整瞬时状态", checked: d.stateAdjust !== false, onChange: (v) => setField("stateAdjust", v) }),
          h(Switch, { label: "事实进待确认", checked: d.pendingFacts !== false, onChange: (v) => setField("pendingFacts", v) }),
          h(Switch, { label: "LLM 判定（暂未启用）", checked: !!d.llmJudge, onChange: (v) => setField("llmJudge", v) })
        ),
        h(Slider, {
          label: "观察窗口", value: typeof d.windowMs === "number" ? d.windowMs : 20000,
          min: 5000, max: 60000, step: 1000, onChange: (v) => setField("windowMs", v),
          format: (v) => Math.round(Number(v) / 1000) + "s",
        }),
        h(Slider, {
          label: "置信门槛", value: typeof d.minConfidence === "number" ? d.minConfidence : 0.7,
          min: 0.3, max: 0.95, step: 0.05, onChange: (v) => setField("minConfidence", v),
          format: (v) => Number(v).toFixed(2),
        }),
        h(Slider, {
          label: "每日写经验上限", value: typeof d.maxWritesPerDay === "number" ? d.maxWritesPerDay : 20,
          min: 1, max: 50, step: 1, onChange: (v) => setField("maxWritesPerDay", v),
          format: (v) => v + " 条",
        })
      );

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "反思策略"),
          h("span", { className: "dsh-golem-region__badge" + (pending.length ? "" : " is-off") },
            pending.length ? pending.length + " 条待确认" : "待机")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          error ? h("div", { className: "dsh-golem-ref-hint is-error" }, error) : null,
          h("div", { className: "dsh-golem-ref-tabs" },
            TABS.map(([key, label]) => h("button", {
              key, type: "button",
              className: "dsh-golem-ref-tab" + (tab === key ? " is-on" : ""),
              onClick: () => setTab(key),
            }, label))),
          tab === "pending" ? pendingTab : tab === "outcomes" ? outcomesTab : settingsTab,
          h("div", { className: "dsh-golem-ref-sep" }),
          h("div", { className: "dsh-golem-ref-hint" },
            "已判定 " + (metrics.evaluated || 0) + " · 已写经验 " + (metrics.written || 0) +
            " · 确认 " + (metrics.pendingConfirmed || 0) + " / 忽略 " + (metrics.pendingRejected || 0))
        )
      );
    }

    function apply(ctx) {
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "reflection",
        priority: 0,
        order: 60,
        label: () => "反思策略（Golem Reflection）",
      }, () => h(ReflectionPanel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

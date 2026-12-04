window.__ModuleLoader__.load({
  id: "dsh-golem-vision",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback } = react;

    const STYLE_ID = "dsh-golem-vision-style";
    const CSS = `
.dsh-golem-vision-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-vision-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); background: var(--dsw-alias-bg-primary,#fff); color: inherit; cursor: pointer; }
.dsh-golem-vision-btn:hover { background: var(--dsw-alias-fill-hover,rgba(0,0,0,.03)); }
.dsh-golem-vision-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-vision-input { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 8px; }
.dsh-golem-vision-slider { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); }
.dsh-golem-vision-slider input[type="range"] { flex: 1; accent-color: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-vision-slider b { width: 64px; text-align: right; font-variant-numeric: tabular-nums; }
.dsh-golem-vision-switch { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); cursor: pointer; }
.dsh-golem-vision-switch input { display: none; }
.dsh-golem-vision-switch i { width: 30px; height: 18px; border-radius: 9px; background: #c9cdd4; position: relative; transition: background .15s; }
.dsh-golem-vision-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-vision-switch input:checked + i { background: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-vision-switch input:checked + i::after { left: 14px; }
.dsh-golem-vision-shot { width: 100%; max-height: 220px; object-fit: contain; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1,#f0f1f3); background: #000; }
.dsh-golem-vision-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-vision-hint.is-error { color: var(--dsw-alias-state-error-primary,#f53f3f); }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-vision/api";
    async function call(path) {
      const res = await fetch(API + path);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    function Panel() {
      const [data, setData] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const [intervalMs, setIntervalMs] = useState(15000);

      const refresh = useCallback(async () => {
        try {
          const state = await call("/state");
          setData(state);
          setIntervalMs(state.config.intervalMs || 15000);
          setError(null);
        } catch (e) { setError(msgOf(e)); }
      }, []);

      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 8000);
        return () => clearInterval(timer);
      }, [refresh]);

      const run = async (fn) => {
        setBusy(true);
        try { await fn(); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      };

      const cfg = (data && data.config) || {};
      const current = (data && data.current) || {};
      const shot = data && data.lastShot;

      const toggle = (key, value) => run(async () => {
        const res = await fetch(API + "/config", jsonBody({ [key]: value }));
        const out = await res.json();
        if (out.ok === false) throw new Error(out.error);
      });

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "视觉感知"),
          h("span", { className: "dsh-golem-region__badge" + (cfg.enabled === false ? " is-off" : "") }, cfg.enabled === false ? "已关闭" : (current.process || "待机"))
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-vision-hint" }, "只读前台窗口标题；截图按需保存到本地，不自动上传。"),
          error ? h("div", { className: "dsh-golem-vision-hint is-error" }, error) : null,
          h("div", { className: "dsh-golem-vision-row" },
            h("label", { className: "dsh-golem-vision-switch" },
              h("input", { type: "checkbox", checked: cfg.enabled !== false, onChange: (e) => toggle("enabled", e.target.checked) }),
              h("i"), "启用窗口感知"),
            h("button", { className: "dsh-golem-vision-btn", disabled: busy, onClick: () => run(() => fetch(API + "/sample", { method: "POST" })) }, "现在看一眼"),
            h("button", { className: "dsh-golem-vision-btn", disabled: busy || cfg.screenshot === false, onClick: () => run(() => fetch(API + "/capture", { method: "POST" })) }, "截图")
          ),
          h("div", { className: "dsh-golem-vision-slider" },
            h("span", null, "采样间隔"),
            h("input", {
              type: "range", min: 5000, max: 60000, step: 5000, value: intervalMs,
              onChange: (e) => setIntervalMs(Number(e.target.value)),
              onMouseUp: () => toggle("intervalMs", intervalMs),
            }),
            h("b", null, Math.round(intervalMs / 1000) + "s")
          ),
          h("div", { className: "dsh-golem-vision-hint" }, "当前：" + (current.text || "还没采到")),
          shot ? h("div", null,
            h("img", { className: "dsh-golem-vision-shot", src: API + "/shot?file=" + encodeURIComponent(shot.name), alt: "截图" }),
            h("div", { className: "dsh-golem-vision-hint" }, "最近截图：" + new Date(shot.at).toLocaleString())
          ) : null
        )
      );
    }

    function apply(ctx) {
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "vision",
        priority: 0,
        order: 10,
        label: () => "视觉感知",
      }, () => h(Panel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

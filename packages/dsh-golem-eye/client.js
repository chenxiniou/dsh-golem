window.__ModuleLoader__.load({
  id: "dsh-golem-eye",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback } = react;

    const STYLE_ID = "dsh-golem-eye-style";
    const CSS = `
.dsh-golem-eye-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1,#f0f1f3); }
.dsh-golem-eye-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary,#646a73); cursor: pointer; }
.dsh-golem-eye-tab.is-on { color: var(--dsw-alias-accent,#3370ff); border-bottom-color: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-eye-section { display: flex; flex-direction: column; gap: 10px; }
.dsh-golem-eye-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-eye-line { display: flex; align-items: center; gap: 8px; min-height: 28px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); }
.dsh-golem-eye-line > span:first-child { flex: 0 0 92px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-eye-btn { padding: 4px 11px; font: inherit; font-size: 12px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); background: var(--dsw-alias-bg-primary,#fff); color: inherit; cursor: pointer; }
.dsh-golem-eye-btn:hover { background: var(--dsw-alias-fill-hover,rgba(0,0,0,.03)); }
.dsh-golem-eye-btn.is-primary { background: var(--dsw-alias-accent,#3370ff); border-color: transparent; color: #fff; }
.dsh-golem-eye-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-eye-input { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 7px; box-sizing: border-box; }
.dsh-golem-eye-num { width: 110px; }
.dsh-golem-eye-textarea { width: 100%; min-height: 64px; resize: vertical; padding: 8px 10px; font: 12px/18px ui-monospace, SFMono-Regular, Consolas, monospace; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 7px; box-sizing: border-box; }
.dsh-golem-eye-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-eye-hint.is-error { color: var(--dsw-alias-state-error-primary,#f53f3f); }
.dsh-golem-eye-pre { margin: 4px 0 0; padding: 8px 10px; font: 11px/16px ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; word-break: break-word; max-height: 260px; overflow: auto; background: var(--dsw-alias-fill-secondary,#f7f8fa); border-radius: 6px; }
.dsh-golem-eye-switch { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); cursor: pointer; user-select: none; }
.dsh-golem-eye-switch input { display: none; }
.dsh-golem-eye-switch i { width: 30px; height: 18px; border-radius: 9px; background: #c9cdd4; position: relative; transition: background .15s; flex: 0 0 auto; }
.dsh-golem-eye-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-eye-switch input:checked + i { background: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-eye-switch input:checked + i::after { left: 14px; }
.dsh-golem-eye-shot { width: 100%; max-height: 220px; object-fit: contain; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1,#f0f1f3); }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-eye/api";
    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);
    const TABS = [["overview", "概览"], ["sense", "感知"], ["settings", "设置"]];

    function Switch({ label, checked, onChange }) {
      return h("label", { className: "dsh-golem-eye-switch" },
        h("input", { type: "checkbox", checked: !!checked, onChange: (e) => onChange(e.target.checked) }),
        h("i"), label);
    }

    function Panel() {
      const [data, setData] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const [tab, setTab] = useState("overview");
      const [intervalMs, setIntervalMs] = useState(15000);
      const [result, setResult] = useState(null);

      const refresh = useCallback(async () => {
        try {
          const s = await call("/state");
          setData(s);
          if (s.config && s.config.intervalMs) setIntervalMs(s.config.intervalMs);
          setError(null);
        } catch (e) { setError(msgOf(e)); }
      }, []);

      useEffect(() => { refresh(); const timer = setInterval(refresh, 6000); return () => clearInterval(timer); }, [refresh]);

      const save = async (patch) => {
        setBusy(true);
        try { await call("/config", jsonBody(patch)); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      };

      const run = async (path, label) => {
        setBusy(true); setError(null);
        try { const r = await call(path, { method: "POST" }); setResult({ label, at: Date.now(), data: r }); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      };

      const cfg = (data && data.config) || {};
      const current = (data && data.current) || {};
      const shot = data && data.lastShot;
      const cap = (key) => cfg[key] !== false;
      const line = (label, value) => h("div", { className: "dsh-golem-eye-line" }, h("span", null, label), h("b", null, value));

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "视觉感知"),
          h("span", { className: "dsh-golem-region__badge" }, current.process || "待机")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-eye-tabs" }, TABS.map(([key, label]) =>
            h("button", { key, type: "button", className: "dsh-golem-eye-tab" + (tab === key ? " is-on" : ""), onClick: () => setTab(key) }, label)
          )),
          error ? h("div", { className: "dsh-golem-eye-hint is-error" }, error) : null,

          tab === "overview" && h("div", { className: "dsh-golem-eye-section" },
            line("当前窗口", current.process || "未知"),
            h("div", { className: "dsh-golem-eye-hint" }, current.text || "还没采到窗口"),
            line("截图", shot ? new Date(shot.at).toLocaleString() : "还没有"),
            line("能力", ["窗口", "截图", "OCR", "控件树", "DOM", "理解"].filter((_, i) => [cap("window"), cap("screenshot"), cap("ocr"), cap("uia"), cap("dom"), cap("understand")][i]).join(" / ") || "全部关闭"),
            shot ? h("img", { className: "dsh-golem-eye-shot", src: API + "/shot?file=" + encodeURIComponent(shot.name), alt: "截图" }) : null
          ),

          tab === "sense" && h("div", { className: "dsh-golem-eye-section" },
            h("div", { className: "dsh-golem-eye-row" },
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("window"), onClick: () => run("/sample", "窗口") }, "看一眼"),
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("screenshot"), onClick: () => run("/capture", "截图") }, "截图"),
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("ocr"), onClick: () => run("/ocr", "OCR") }, "OCR"),
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("uia"), onClick: () => run("/uia", "控件树") }, "读控件树"),
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("dom"), onClick: () => run("/dom", "DOM") }, "读 DOM"),
              h("button", { className: "dsh-golem-eye-btn", disabled: busy || !cap("understand"), onClick: () => run("/understand", "理解") }, "理解当前")
            ),
            h("div", { className: "dsh-golem-eye-hint" }, result ? "最近：" + result.label : "选一个感知动作，结果会显示在这里。"),
            result ? h("pre", { className: "dsh-golem-eye-pre" }, JSON.stringify(result.data, null, 2).slice(0, 6000)) : null
          ),

          tab === "settings" && h("div", { className: "dsh-golem-eye-section" },
            h("div", { className: "dsh-golem-eye-row" },
              h(Switch, { label: "窗口感知", checked: cap("window"), onChange: (v) => save({ window: v }) }),
              h(Switch, { label: "自动采样", checked: cap("autoSample"), onChange: (v) => save({ autoSample: v }) }),
              h(Switch, { label: "截图", checked: cap("screenshot"), onChange: (v) => save({ screenshot: v }) })
            ),
            h("div", { className: "dsh-golem-eye-row" },
              h(Switch, { label: "OCR", checked: cap("ocr"), onChange: (v) => save({ ocr: v }) }),
              h(Switch, { label: "控件树", checked: cap("uia"), onChange: (v) => save({ uia: v }) }),
              h(Switch, { label: "DOM", checked: cap("dom"), onChange: (v) => save({ dom: v }) }),
              h(Switch, { label: "理解", checked: cap("understand"), onChange: (v) => save({ understand: v }) })
            ),
            h("div", { className: "dsh-golem-eye-line" }, h("span", null, "采样间隔"),
              h("input", { className: "dsh-golem-eye-input", type: "range", min: 5000, max: 60000, step: 5000, value: intervalMs,
                onChange: (e) => setIntervalMs(Number(e.target.value)),
                onMouseUp: () => save({ intervalMs }),
              }),
              h("b", null, Math.round(intervalMs / 1000) + "s")
            ),
            h("div", { className: "dsh-golem-eye-line" }, h("span", null, "截图保留"),
              h("input", { className: "dsh-golem-eye-input dsh-golem-eye-num", type: "number", min: 1, max: 200, value: cfg.maxShots ?? 20,
                onChange: (e) => save({ maxShots: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-eye-line" }, h("span", null, "OCR 语言"),
              h("input", { className: "dsh-golem-eye-input", type: "text", placeholder: "留空跟随系统，如 zh-Hans", value: cfg.ocrLanguage || "",
                onChange: (e) => save({ ocrLanguage: e.target.value }) })
            ),
            h("div", { className: "dsh-golem-eye-line" }, h("span", null, "控件深度"),
              h("input", { className: "dsh-golem-eye-input dsh-golem-eye-num", type: "number", min: 1, max: 10, value: cfg.uiaDepth ?? 4,
                onChange: (e) => save({ uiaDepth: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-eye-line" }, h("span", null, "DOM 端口"),
              h("input", { className: "dsh-golem-eye-input dsh-golem-eye-num", type: "number", min: 1, max: 65535, value: cfg.domPort ?? 9333,
                onChange: (e) => save({ domPort: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-eye-line", style: { alignItems: "flex-start" } }, h("span", null, "隐私黑名单"),
              h("textarea", { className: "dsh-golem-eye-textarea", style: { minHeight: 44 }, placeholder: "每行一个进程名，如 keepass", value: (cfg.blacklist || []).join("\n"),
                onChange: (e) => save({ blacklist: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) }) })
            ),
            h("div", { className: "dsh-golem-eye-hint" }, "这些是视觉功能开关；器官启停仍由 Golems 身体构成控制。")
          )
        )
      );
    }

    function apply(ctx) {
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "vision",
        priority: 0,
        order: 20,
        label: () => "视觉感知",
      }, () => h(Panel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

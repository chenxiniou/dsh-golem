window.__ModuleLoader__.load({
  id: "dsh-golem-action",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback } = react;

    const STYLE_ID = "dsh-golem-action-style";
    const CSS = `
.dsh-golem-action-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-action-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); background: var(--dsw-alias-bg-primary,#fff); color: inherit; cursor: pointer; }
.dsh-golem-action-btn:hover { background: var(--dsw-alias-fill-hover,rgba(0,0,0,.03)); }
.dsh-golem-action-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-action-input { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 8px; }
.dsh-golem-action-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-action-hint.is-error { color: var(--dsw-alias-state-error-primary,#f53f3f); }
.dsh-golem-action-list { display: flex; flex-direction: column; gap: 6px; max-height: 200px; overflow: auto; }
.dsh-golem-action-item { border: 1px solid var(--dsw-alias-border-l1,#f0f1f3); border-radius: 8px; padding: 6px 8px; font-size: 12px; display: flex; gap: 8px; align-items: center; }
.dsh-golem-action-pill { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--dsw-alias-fill-secondary,#f2f3f5); }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-action/api";
    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);

    function Panel() {
      const [data, setData] = useState(null);
      const [catalog, setCatalog] = useState([]);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [collapsed, setCollapsed] = useState(false);
      const [tool, setTool] = useState("open_url");
      const [args, setArgs] = useState(JSON.stringify({ url: "https://www.bilibili.com" }, null, 2));
      const [last, setLast] = useState(null);

      const refresh = useCallback(async () => {
        try {
          const [state, tools] = await Promise.all([call("/state"), call("/tools")]);
          setData(state);
          setCatalog(Array.isArray(tools && tools.tools) ? tools.tools : []);
          setError(null);
        } catch (e) { setError(msgOf(e)); }
      }, []);

      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 8000);
        return () => clearInterval(timer);
      }, [refresh]);

      const invoke = async (toolName, argsObj) => {
        setBusy(true);
        setError(null);
        try {
          const response = await call("/run", jsonBody({ tool: toolName, args: argsObj }));
          setLast({ tool: toolName, args: argsObj, response });
          await refresh();
        } catch (e) {
          setLast({ tool: toolName, args: argsObj, response: { ok: false, error: msgOf(e) } });
          setError(msgOf(e));
        } finally { setBusy(false); }
      };

      const runEditor = () => {
        let parsed;
        try { parsed = JSON.parse(args || "{}"); }
        catch (e) { setError("参数不是合法 JSON：" + msgOf(e)); return; }
        invoke(tool, parsed);
      };

      const pickTool = (name) => {
        const item = catalog.find((x) => x.name === name);
        setTool(name);
        setArgs(JSON.stringify(item && item.example ? item.example : {}, null, 2));
      };

      const cfg = (data && data.config) || {};
      const history = (data && data.history) || [];
      const current = catalog.find((x) => x.name === tool);

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "行动执行"),
          h("span", { className: "dsh-golem-region__badge" + (cfg.enabled === false ? " is-off" : "") }, cfg.enabled === false ? "已关闭" : (history.length ? "已执行 " + history.length + " 次" : "待机"))
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-action-hint" }, "下面是它现在能执行的动作。点「试跑」会真的执行；音乐需要 lx-music-for-dsh。"),
          error ? h("div", { className: "dsh-golem-action-hint is-error" }, error) : null,

          h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "8px" } },
            catalog.map((item) => h("div", {
              key: item.name,
              style: { border: "1px solid rgba(127,127,127,.22)", borderRadius: 8, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4, opacity: item.available ? 1 : .45 }
            },
              h("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
                h("strong", { style: { fontSize: 13 } }, item.label),
                h("span", { className: "dsh-golem-action-pill" }, item.name),
                h("span", { style: { marginLeft: "auto", fontSize: 11, opacity: .65 } }, item.available ? "可用" : "不可用")
              ),
              h("div", { className: "dsh-golem-action-hint" }, item.description),
              h("code", { style: { fontSize: 11, opacity: .75, whiteSpace: "pre-wrap", wordBreak: "break-all" } }, JSON.stringify(item.example)),
              h("button", { className: "dsh-golem-action-btn", style: { alignSelf: "flex-start" }, disabled: busy || !item.available, onClick: () => invoke(item.name, item.example) }, "试跑")
            ))
          ),

          h("div", { className: "dsh-golem-action-hint", style: { marginTop: 8 } }, "调试台：选工具、改参数、直接执行。"),
          h("div", { className: "dsh-golem-action-row" },
            h("select", { className: "dsh-golem-action-input", style: { flex: "0 1 220px" }, value: tool, onChange: (e) => pickTool(e.target.value) },
              catalog.map((item) => h("option", { key: item.name, value: item.name }, item.label + " · " + item.name))
            ),
            h("button", { className: "dsh-golem-action-btn", disabled: busy || !current || !current.available, onClick: runEditor }, "执行")
          ),
          h("textarea", {
            className: "dsh-golem-action-input",
            style: { width: "100%", minHeight: 64, fontFamily: "monospace", fontSize: 12, boxSizing: "border-box" },
            value: args,
            spellCheck: false,
            onChange: (e) => setArgs(e.target.value)
          }),

          last ? h("div", { className: "dsh-golem-action-item", style: { display: "block" } },
            h("div", { style: { display: "flex", gap: 8, alignItems: "center" } },
              h("span", { className: "dsh-golem-action-pill" }, last.tool),
              h("span", null, last.response && last.response.ok === false ? "失败" : "完成"),
              h("span", { className: "dsh-golem-action-hint", style: { marginLeft: "auto" } }, (last.response && last.response.ms) ? last.response.ms + "ms" : "")
            ),
            h("pre", { style: { margin: "6px 0 0", fontSize: 11, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 220, overflow: "auto" } }, JSON.stringify({ args: last.args, result: last.response }, null, 2))
          ) : null,

          h("div", { className: "dsh-golem-action-list", style: { marginTop: 8 } },
            history.length === 0
              ? h("div", { className: "dsh-golem-action-hint" }, "还没有执行记录。")
              : history.map((item, index) => h("div", { className: "dsh-golem-action-item", key: item.at + "-" + index },
                  h("span", { className: "dsh-golem-action-pill" }, item.tool),
                  h("span", null, item.ok ? "成功" : item.error),
                  h("span", { className: "dsh-golem-action-hint", style: { marginLeft: "auto" } }, item.ms + "ms")
                )))
        )
      );
    }

    function apply(ctx) {
      ctx.slots.inject("golem.module", () => ctx.slots.register({
        name: "golem.module",
        id: "action",
        priority: 0,
        order: 50,
        label: () => "行动执行",
      }, () => h(Panel, {})));
    }

    return { inject: ["slots"], apply };
  },
});

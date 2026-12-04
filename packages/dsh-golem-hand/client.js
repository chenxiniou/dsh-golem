window.__ModuleLoader__.load({
  id: "dsh-golem-hand",
  factory: (require) => {
    const react = require("react");
    const h = react.createElement;
    const { useState, useEffect, useCallback } = react;

    const STYLE_ID = "dsh-golem-hand-style";
    const CSS = `
.dsh-golem-hand-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1,#f0f1f3); }
.dsh-golem-hand-tab { padding: 6px 10px; font: inherit; font-size: 12px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-tertiary,#646a73); cursor: pointer; }
.dsh-golem-hand-tab.is-on { color: var(--dsw-alias-accent,#3370ff); border-bottom-color: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-hand-section { display: flex; flex-direction: column; gap: 10px; }
.dsh-golem-hand-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-hand-line { display: flex; align-items: center; gap: 8px; min-height: 28px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); }
.dsh-golem-hand-line > span:first-child { flex: 0 0 92px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-hand-line > b { font-weight: 600; color: var(--dsw-alias-label-primary,#1f2329); }
.dsh-golem-hand-btn { padding: 4px 11px; font: inherit; font-size: 12px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); background: var(--dsw-alias-bg-primary,#fff); color: inherit; cursor: pointer; }
.dsh-golem-hand-btn:hover { background: var(--dsw-alias-fill-hover,rgba(0,0,0,.03)); }
.dsh-golem-hand-btn.is-primary { background: var(--dsw-alias-accent,#3370ff); border-color: transparent; color: #fff; }
.dsh-golem-hand-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-hand-input, .dsh-golem-hand-select { padding: 5px 9px; font: inherit; font-size: 12px; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 7px; box-sizing: border-box; }
.dsh-golem-hand-num { width: 110px; }
.dsh-golem-hand-textarea { width: 100%; min-height: 72px; resize: vertical; padding: 8px 10px; font: 12px/18px ui-monospace, SFMono-Regular, Consolas, monospace; color: inherit; background: var(--dsw-alias-bg-primary,#fff); border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); border-radius: 7px; box-sizing: border-box; }
.dsh-golem-hand-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary,#646a73); }
.dsh-golem-hand-hint.is-error { color: var(--dsw-alias-state-error-primary,#f53f3f); }
.dsh-golem-hand-list { display: flex; flex-direction: column; max-height: 300px; overflow: auto; }
.dsh-golem-hand-item { display: flex; gap: 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l1,#f0f1f3); font-size: 12px; }
.dsh-golem-hand-item:last-child { border-bottom: none; }
.dsh-golem-hand-item__main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dsh-golem-hand-item__name { font-weight: 600; font-size: 12px; }
.dsh-golem-hand-pill { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--dsw-alias-fill-secondary,#f2f3f5); color: var(--dsw-alias-label-secondary,#4e5969); }
.dsh-golem-hand-filter { display: flex; gap: 4px; flex-wrap: wrap; margin: 2px 0 4px; }
.dsh-golem-hand-filter button { padding: 4px 9px; font: inherit; font-size: 11px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2,#e5e6eb); background: var(--dsw-alias-bg-primary,#fff); color: var(--dsw-alias-label-secondary,#4e5969); cursor: pointer; }
.dsh-golem-hand-filter button.is-on { background: var(--dsw-alias-accent,#3370ff); border-color: transparent; color: #fff; }
.dsh-golem-hand-switch { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--dsw-alias-label-secondary,#4e5969); cursor: pointer; user-select: none; }
.dsh-golem-hand-switch input { display: none; }
.dsh-golem-hand-switch i { width: 30px; height: 18px; border-radius: 9px; background: #c9cdd4; position: relative; transition: background .15s; flex: 0 0 auto; }
.dsh-golem-hand-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-hand-switch input:checked + i { background: var(--dsw-alias-accent,#3370ff); }
.dsh-golem-hand-switch input:checked + i::after { left: 14px; }
.dsh-golem-hand-pre { margin: 4px 0 0; padding: 8px 10px; font: 11px/16px ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; word-break: break-word; max-height: 220px; overflow: auto; background: var(--dsw-alias-fill-secondary,#f7f8fa); border-radius: 6px; }
`;
    if (typeof document !== "undefined" && document.getElementById(STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const API = "/golem-hand/api";
    async function call(path, options) {
      const res = await fetch(API + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ("HTTP " + res.status));
      return data;
    }
    const jsonBody = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const msgOf = (e) => (e && e.message) ? e.message : String(e);
    const TABS = [["overview", "概览"], ["tools", "工具"], ["settings", "设置"], ["history", "记录"]];

    function Switch({ label, checked, onChange }) {
      return h("label", { className: "dsh-golem-hand-switch" },
        h("input", { type: "checkbox", checked: !!checked, onChange: (e) => onChange(e.target.checked) }),
        h("i"), label);
    }

    function Panel() {
      const [data, setData] = useState(null);
      const [catalog, setCatalog] = useState([]);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [tab, setTab] = useState("overview");
      const [collapsed, setCollapsed] = useState(false);
      const [tool, setTool] = useState("open_url");
      const [toolGroup, setToolGroup] = useState("应用与窗口");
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

      useEffect(() => { refresh(); const timer = setInterval(refresh, 6000); return () => clearInterval(timer); }, [refresh]);

      const save = async (patch) => {
        setBusy(true);
        try { await call("/config", jsonBody(patch)); await refresh(); }
        catch (e) { setError(msgOf(e)); }
        finally { setBusy(false); }
      };

      const invoke = async (toolName, argsObj) => {
        setBusy(true); setError(null);
        try {
          const response = await call("/run", jsonBody({ tool: toolName, args: argsObj }));
          setLast({ tool: toolName, args: argsObj, response });
          await refresh();
        } catch (e) {
          setLast({ tool: toolName, args: argsObj, response: { ok: false, error: msgOf(e) } });
          setError(msgOf(e));
        } finally { setBusy(false); }
      };

      const pickTool = (name) => {
        setTool(name);
        const item = catalog.find((x) => x.name === name);
        setArgs(JSON.stringify(item && item.example ? item.example : {}, null, 2));
      };

      const runEditor = () => {
        try { void invoke(tool, JSON.parse(args || "{}")); }
        catch (e) { setError("参数不是合法 JSON：" + msgOf(e)); }
      };

      const cfg = (data && data.config) || {};
      const history = (data && data.history) || [];
      const current = catalog.find((x) => x.name === tool);
      const groups = [
        { title: "应用与窗口", names: ["open_app", "focus_window", "open_url", "write_note", "reminder"] },
        { title: "聊天", names: ["send_to_app", "desktop_chat_send", "desktop_chat_read"] },
        { title: "桌面操作", names: ["desktop_click", "desktop_key", "desktop_type", "desktop_scroll"] },
        { title: "文件", names: ["file_read", "file_list", "file_write", "make_folder"] },
        { title: "音乐", names: ["music_play", "music_control", "music_next", "music_prev"] },
        { title: "桌面任务", names: ["os_task_start", "os_task_status", "os_task_cancel"] },
      ].map((group) => ({
        ...group,
        items: group.names.map((name) => catalog.find((item) => item.name === name)).filter(Boolean),
      }));
      const groupedNames = new Set(groups.flatMap((group) => group.items.map((item) => item.name)));
      const leftovers = catalog.filter((item) => !groupedNames.has(item.name));
      if (leftovers.length) groups.push({ title: "其他", names: [], items: leftovers });

      const statusRow = (label, value) => h("div", { className: "dsh-golem-hand-line" }, h("span", null, label), h("b", null, value));

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "行动执行"),
          h("span", { className: "dsh-golem-region__badge" }, history.length ? "已执行 " + history.length + " 次" : "待机")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-hand-tabs" }, TABS.map(([key, label]) =>
            h("button", { key, type: "button", className: "dsh-golem-hand-tab" + (tab === key ? " is-on" : ""), onClick: () => setTab(key) }, label)
          )),
          error ? h("div", { className: "dsh-golem-hand-hint is-error" }, error) : null,

          tab === "overview" && h("div", { className: "dsh-golem-hand-section" },
            statusRow("工具", catalog.filter((x) => x.available).length + " / " + catalog.length + " 可用"),
            statusRow("音乐", data && data.music === false ? "不可用" : "可用"),
            statusRow("最近", last ? last.tool + " · " + (last.response && last.response.ok === false ? "失败" : "完成") : "还没有执行"),
            h("div", { className: "dsh-golem-hand-hint" }, "行动由 Golems 统一启停；这里只调执行参数，不接管器官开关。")
          ),

          tab === "tools" && h("div", { className: "dsh-golem-hand-section" },
            h("div", { className: "dsh-golem-hand-filter" },
              groups.map((group) => [group.title, group.title]).map(([key, label]) =>
                h("button", {
                  key, type: "button",
                  className: toolGroup === key ? "is-on" : "",
                  onClick: () => setToolGroup(key),
                }, label))),
            groups.filter((group) => group.title === toolGroup).map((group) => group.items.length ? h("div", { key: group.title },
              h("div", { className: "dsh-golem-hand-hint", style: { fontWeight: 600, marginBottom: 2 } }, group.title + " · " + group.items.length),
              h("div", { className: "dsh-golem-hand-list" }, group.items.map((item) =>
                h("div", { className: "dsh-golem-hand-item", key: item.name },
                  h("div", { className: "dsh-golem-hand-item__main" },
                    h("div", { className: "dsh-golem-hand-item__name" }, item.label, h("span", { className: "dsh-golem-hand-pill", style: { marginLeft: 6 } }, item.name)),
                    h("div", { className: "dsh-golem-hand-hint" }, item.description)
                  ),
                  h("button", { className: "dsh-golem-hand-btn", disabled: busy || !item.available, onClick: () => invoke(item.name, item.example) }, "试跑")
                )
              ))
            ) : null),
            h("div", { className: "dsh-golem-hand-hint", style: { marginTop: 4 } }, "调试：选工具、改参数、执行。"),
            h("div", { className: "dsh-golem-hand-row" },
              h("select", { className: "dsh-golem-hand-select", style: { flex: "0 1 220px" }, value: tool, onChange: (e) => pickTool(e.target.value) },
                catalog.map((item) => h("option", { key: item.name, value: item.name }, item.label + " · " + item.name))
              ),
              h("button", { className: "dsh-golem-hand-btn is-primary", disabled: busy || !current || !current.available, onClick: runEditor }, "执行")
            ),
            h("textarea", { className: "dsh-golem-hand-textarea", value: args, spellCheck: false, onChange: (e) => setArgs(e.target.value) })
          ),

          tab === "settings" && h("div", { className: "dsh-golem-hand-section" },
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "高风险确认"),
              h(Switch, { label: "", checked: cfg.confirmHighRisk !== false, onChange: (v) => save({ confirmHighRisk: v }) })
            ),
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "桌面点击确认"),
              h(Switch, { label: "", checked: cfg.desktopRequireConfirm !== false, onChange: (v) => save({ desktopRequireConfirm: v }) })
            ),
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "最大步数"),
              h("input", { className: "dsh-golem-hand-input dsh-golem-hand-num", type: "number", min: 1, max: 200, value: cfg.maxOsSteps ?? 40,
                onChange: (e) => save({ maxOsSteps: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "历史条数"),
              h("input", { className: "dsh-golem-hand-input dsh-golem-hand-num", type: "number", min: 10, max: 200, value: cfg.maxHistory ?? 50,
                onChange: (e) => save({ maxHistory: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "豆包端口"),
              h("input", { className: "dsh-golem-hand-input dsh-golem-hand-num", type: "number", min: 1, max: 65535, value: cfg.doubaoDebugPort ?? 9333,
                onChange: (e) => save({ doubaoDebugPort: Number(e.target.value) }) })
            ),
            h("div", { className: "dsh-golem-hand-line" }, h("span", null, "浏览器"),
              h("input", { className: "dsh-golem-hand-input", style: { flex: "1 1 auto" }, type: "text", placeholder: "留空使用系统默认", value: cfg.browserExe || "",
                onChange: (e) => save({ browserExe: e.target.value }) })
            ),
            h("div", { className: "dsh-golem-hand-hint" }, "修改后立即生效；器官启停仍由 Golems 身体构成控制。")
          ),

          tab === "history" && h("div", { className: "dsh-golem-hand-section" },
            history.length === 0 ? h("div", { className: "dsh-golem-hand-hint" }, "还没有执行记录。") :
              h("div", { className: "dsh-golem-hand-list" }, history.map((item, index) =>
                h("div", { className: "dsh-golem-hand-item", key: item.at + "-" + index },
                  h("span", { className: "dsh-golem-hand-pill" }, item.tool),
                  h("div", { className: "dsh-golem-hand-item__main" }, h("span", { className: "dsh-golem-hand-hint" }, item.ok ? "成功" : (item.error || "失败"))),
                  h("span", { className: "dsh-golem-hand-hint" }, item.ms + "ms")
                )
              ))
          )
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

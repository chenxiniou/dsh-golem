window.__ModuleLoader__.load({
  id: "dsh-golem",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    let react = require("react");

    // ── 注入共享样式（仅注入一次） ──────────────────────────────────────────
    const GOLEM_STYLE_ID = "dsh-golem-style";
    const CSS = `
.dsh-golem { max-width: 760px; padding: 4px 0 32px; display: flex; flex-direction: column; color: var(--dsw-alias-label-primary, #1f2329); font-size: 13px; }
.dsh-golem__header { padding: 8px 4px 18px; }
.dsh-golem__title { margin: 0; font-size: 20px; font-weight: 600; line-height: 28px; }
.dsh-golem__subtitle { margin: 6px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-region { border-bottom: 1px solid var(--dsw-alias-border-l2, #e5e6eb); }
.dsh-golem-region__head { box-sizing: border-box; cursor: pointer; width: 100%; text-align: left; background: transparent; border: none; font: inherit; color: inherit; display: flex; align-items: center; gap: 8px; padding: 14px 4px; }
.dsh-golem-region__head:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-region__chev { width: 14px; font-size: 12px; color: var(--dsw-alias-label-tertiary, #646a73); transition: transform .15s; }
.dsh-golem-region__title { font-size: 15px; font-weight: 600; }
.dsh-golem-region__badge { margin-left: auto; font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--dsw-alias-fill-secondary, #f2f3f5); color: var(--dsw-alias-label-secondary, #4e5969); }
.dsh-golem-region__badge.is-off { color: var(--dsw-alias-state-warning-primary, #ff7d00); }
.dsh-golem-region__badge.is-slot { color: var(--dsw-alias-accent, #3370ff); background: var(--dsw-alias-fill-accent, rgba(51,112,255,0.1)); }
.dsh-golem-region__body { padding: 2px 4px 18px 26px; display: flex; flex-direction: column; gap: 12px; }
.dsh-golem-organ-switch { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--dsw-alias-label-secondary, #4e5969); cursor: pointer; user-select: none; margin-left: auto; }
.dsh-golem-organ-switch input { display: none; }
.dsh-golem-organ-switch i { width: 28px; height: 16px; border-radius: 8px; background: #c9cdd4; position: relative; transition: background .15s; flex: 0 0 auto; }
.dsh-golem-organ-switch i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: left .15s; }
.dsh-golem-organ-switch input:checked + i { background: var(--dsw-alias-accent, #3370ff); }
.dsh-golem-organ-switch input:checked + i::after { left: 14px; }
.dsh-golem-organ-switch input:disabled + i { opacity: .35; }
.dsh-golem-field { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.dsh-golem-field__label { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-golem-field__name { font-size: 13px; }
.dsh-golem-field__desc { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-field__control { flex: 0 0 240px; display: flex; justify-content: flex-end; }
.dsh-golem-field__control input[type="text"],
.dsh-golem-field__control input[type="number"],
.dsh-golem-field__control textarea,
.dsh-golem-field__control select { width: 100%; box-sizing: border-box; padding: 6px 10px; font: inherit; font-size: 13px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-field__control textarea { resize: vertical; min-height: 60px; }
.dsh-golem-field__control input[type="checkbox"] { width: 16px; height: 16px; margin-top: 3px; cursor: pointer; }
.dsh-golem__slot { margin-top: 0; }
.dsh-golem__status { font-size: 12px; padding: 16px 4px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem__status.is-error { color: var(--dsw-alias-state-error-primary, #f53f3f); }
.dsh-golem-pets { display: flex; flex-direction: column; gap: 8px; }
.dsh-golem-pet { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 10px; cursor: pointer; background: var(--dsw-alias-bg-primary, #fff); }
.dsh-golem-pet:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.02)); }
.dsh-golem-pet.is-on { border-color: var(--dsw-alias-accent, #3370ff); background: var(--dsw-alias-fill-accent, rgba(51,112,255,0.06)); }
.dsh-golem-dot { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; background: #c9cdd4; }
.dsh-golem-dot.is-on { background: #34c759; }
.dsh-golem-dot.is-err { background: #f53f3f; }
.dsh-golem-pet__main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-golem-pet__name { font-size: 13px; }
.dsh-golem-pet__meta { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.dsh-golem-btn { padding: 5px 12px; font: inherit; font-size: 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); background: var(--dsw-alias-bg-primary, #fff); color: inherit; cursor: pointer; }
.dsh-golem-btn:hover { background: var(--dsw-alias-fill-hover, rgba(0,0,0,0.03)); }
.dsh-golem-btn.is-primary { background: var(--dsw-alias-accent, #3370ff); border-color: transparent; color: #fff; }
.dsh-golem-btn:disabled { opacity: .45; cursor: default; }
.dsh-golem-input { flex: 1 1 220px; min-width: 160px; padding: 6px 10px; font: inherit; font-size: 13px; color: inherit; background: var(--dsw-alias-bg-primary, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e6eb); border-radius: 8px; }
.dsh-golem-hint { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, #646a73); }
.dsh-golem-sep { height: 1px; background: var(--dsw-alias-border-l1, #f0f1f3); margin: 2px 0; }
`;
    if (typeof document !== "undefined" && document.getElementById(GOLEM_STYLE_ID) === null) {
      const style = document.createElement("style");
      style.id = GOLEM_STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const h = react.createElement;
    const { useState, useEffect, useRef, useCallback } = react;

    // ── 契约常量（也导出，供外部模块作者引用） ──────────────────────────────
    const GOLEM_NS = "Golems";                  // settings 命名空间（= cordis.patch.yml entry id）
    const GOLEM_SECTION_ID = "golems";          // settings.section 的 id
    const GOLEM_MODULE_SLOT = "golem.module";   // 子插槽名：内置六模块 + 外部模块都注入这里
    const BUILTIN_PRIORITY = 100;               // 内置模块的 priority；外部要替换须用更低值（如 0）
    // 每个内置模块的显示顺序（外部替换时设相同 order 可留在原位）
    const ROLE_ORDERS = {
      vision: 10, hearing: 20, cognition: 30, language: 40, action: 50, reflection: 60,
    };

    // ── 字段定义 ──────────────────────────────────────────────────────────
    // manager 是总控，不属于可替换模块，由 GolemsPage 直接渲染在顶部。
    const MANAGER_FIELDS = [
      { key: "enabled", type: "boolean", desc: "Golems 总开关：关闭后所有器官停止处理" },
      { key: "loopEnabled", type: "boolean", desc: "启用感知 → 思考 → 行动 → 再感知 → 反思 完整闭环" },
      { key: "turnTimeoutMs", type: "number", desc: "单轮闭环超时（毫秒）" },
      { key: "maxTurns", type: "number", desc: "最大连续轮数，0 = 不限" },
      { key: "reobserveOnMismatch", type: "boolean", desc: "预期与实际不符时自动触发再感知" },
      { key: "logLevel", type: "union", options: ["debug", "info", "warn", "error"], desc: "日志级别" },
    ];

    // ── 加载 Golems 命名空间的 hook（供 manager 区与每个模块区共用） ────────
    function useGolemNamespace(settings) {
      const [value, setValue] = useState({});
      const valueRef = useRef({});
      const [revision, setRevision] = useState(-1);
      const [status, setStatus] = useState("loading");
      const [error, setError] = useState(null);
      const writeTimer = useRef(null);

      const setValueSafe = useCallback((updater) => {
        setValue((prev) => {
          const next = typeof updater === "function" ? updater(prev) : updater;
          valueRef.current = next;
          return next;
        });
      }, []);

      useEffect(() => {
        let alive = true;
        const load = async () => {
          try {
            const res = await settings.describe();
            if (!res.ok) throw new Error((res.error && res.error.message) ? res.error.message : "describe failed");
            const view = ((res.value && res.value.namespaces) || []).find((v) => v.ns === GOLEM_NS);
            if (!alive) return;
            if (!view) { setStatus("error"); setError("Golems 命名空间不可用"); return; }
            valueRef.current = view.value || {};
            setValue(view.value || {});
            setRevision(view.revision);
            setStatus("ready");
          } catch (e) {
            if (alive) { setStatus("error"); setError((e && e.message) ? e.message : String(e)); }
          }
        };
        load();
        return () => { alive = false; };
      }, [settings]);

      // moduleKey 为 null 时写顶层字段，否则写 Golems[moduleKey] 子对象（合并）。
      const persist = useCallback((moduleKey, fieldKey, rawValue) => {
        setValueSafe((prev) => {
          if (moduleKey == null) return { ...prev, [fieldKey]: rawValue };
          return { ...prev, [moduleKey]: { ...(prev[moduleKey] || {}), [fieldKey]: rawValue } };
        });
        if (writeTimer.current) clearTimeout(writeTimer.current);
        writeTimer.current = setTimeout(async () => {
          try {
            let patch;
            if (moduleKey == null) {
              patch = { [fieldKey]: valueRef.current[fieldKey] };
            } else {
              patch = { [moduleKey]: valueRef.current[moduleKey] || {} };
            }
            const res = await settings.update(GOLEM_NS, patch, revision);
            if (!res.ok) throw new Error((res.error && res.error.message) ? res.error.message : "update failed");
            valueRef.current = res.value.value || {};
            setValue(res.value.value || {});
            setRevision(res.value.revision);
            setError(null);
          } catch (e) {
            setError("写入失败：" + ((e && e.message) ? e.message : String(e)));
            try {
              const res = await settings.describe();
              if (res.ok) {
                const view = ((res.value && res.value.namespaces) || []).find((v) => v.ns === GOLEM_NS);
                if (view) { valueRef.current = view.value || {}; setValue(view.value || {}); setRevision(view.revision); }
              }
            } catch (_) { /* ignore */ }
          }
        }, 350);
      }, [settings, revision, setValueSafe]);

      return { value, status, error, persist };
    }

    // 渲染单个字段控件
    function renderField(persist, moduleKey, field, moduleValue) {
      const val = moduleValue[field.key];
      let control;
      if (field.type === "boolean") {
        control = h("input", { type: "checkbox", checked: !!val, onChange: (e) => persist(moduleKey, field.key, e.target.checked) });
      } else if (field.type === "number") {
        control = h("input", { type: "number", value: (val === undefined || val === null) ? "" : val, onChange: (e) => persist(moduleKey, field.key, e.target.value === "" ? 0 : Number(e.target.value)) });
      } else if (field.type === "union") {
        control = h("select", { value: val, onChange: (e) => persist(moduleKey, field.key, e.target.value) },
          (field.options || []).map((o) => h("option", { key: o, value: o }, o))
        );
      } else if (field.multiline) {
        control = h("textarea", { value: (val === undefined || val === null) ? "" : val, rows: 3, onChange: (e) => persist(moduleKey, field.key, e.target.value) });
      } else {
        control = h("input", { type: "text", value: (val === undefined || val === null) ? "" : val, onChange: (e) => persist(moduleKey, field.key, e.target.value) });
      }
      return h("div", { className: "dsh-golem-field", key: field.key },
        h("div", { className: "dsh-golem-field__label" },
          h("span", { className: "dsh-golem-field__name" }, field.key),
          h("span", { className: "dsh-golem-field__desc" }, field.desc)
        ),
        h("div", { className: "dsh-golem-field__control" }, control)
      );
    }

    // 闭环总控区（GolemsPage 直接渲染，不走插槽，不可被替换）
    function ManagerRegion({ settings }) {
      const { value, status, error, persist } = useGolemNamespace(settings);
      const [collapsed, setCollapsed] = useState(false);
      if (status === "loading") return h("section", { className: "dsh-golem-region" }, h("div", { className: "dsh-golem__status" }, "加载中…"));
      if (status === "error") return h("section", { className: "dsh-golem-region" }, h("div", { className: "dsh-golem__status is-error" }, "加载失败：" + (error || "未知错误")));
      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "闭环总控")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          error ? h("div", { className: "dsh-golem__status is-error" }, error) : null,
          h("label", { className: "dsh-golem-switch", style: { marginBottom: 10 } },
            h("input", {
              type: "checkbox",
              checked: value.enabled !== false,
              onChange: async (e) => {
                const enabled = e.target.checked;
                await persist(null, "enabled", enabled);
              },
            }),
            h("i", null),
            value.enabled === false ? "Golems 已关闭" : "Golems 总开关"
          ),
          MANAGER_FIELDS.filter((f) => f.key !== "enabled").map((f) => renderField(persist, null, f, value))
        )
      );
    }

    async function golemApi(path, options) {
      const res = await fetch("/golem/api" + path, options);
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) {
        throw new Error((data && data.error) || ("HTTP " + res.status));
      }
      return data;
    }

    const jsonPost = (body) => ({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    function DisplayRegion() {
      const [state, setState] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState(null);
      const [text, setText] = useState("戈莱姆已接入，听得到我说话吗？");
      const [collapsed, setCollapsed] = useState(false);

      const load = useCallback(async () => {
        try {
          const data = await golemApi("/state");
          setState(data);
          setError(null);
        } catch (e) {
          setError((e && e.message) ? e.message : String(e));
        }
      }, []);

      useEffect(() => {
        load();
        const timer = setInterval(load, 8000);
        return () => clearInterval(timer);
      }, [load]);

      const run = useCallback(async (fn) => {
        setBusy(true);
        try { await fn(); await load(); }
        catch (e) { setError((e && e.message) ? e.message : String(e)); }
        finally { setBusy(false); }
      }, [load]);

      const display = (state && state.display) || {};
      const loop = (state && state.loop) || {};
      const pets = (state && state.pets) || [];
      const online = pets.filter((p) => p.online);
      const current = pets.find((p) => p.id === display.pet) || online[0] || null;
      const currentPet = current
        ? (current.pets.find((p) => p.id === display.petId) || current.pets[0] || null)
        : null;

      const rows = [];
      for (const adapter of pets) {
        if (adapter.pets.length === 0) {
          rows.push(h("div", { className: "dsh-golem-pet", key: adapter.id },
            h("span", { className: "dsh-golem-dot" + (adapter.online ? " is-on" : " is-err") }),
            h("div", { className: "dsh-golem-pet__main" },
              h("span", { className: "dsh-golem-pet__name" }, adapter.label),
              h("span", { className: "dsh-golem-pet__meta" },
                adapter.installed === false ? "未安装" : (adapter.error || "未发现实例"))
            )
          ));
          continue;
        }
        for (const pet of adapter.pets) {
          const selected = adapter.id === display.pet && pet.id === display.petId;
          rows.push(h("div", {
            key: adapter.id + "/" + pet.id,
            className: "dsh-golem-pet" + (selected ? " is-on" : ""),
            onClick: () => { if (!busy) run(() => golemApi("/select", jsonPost({ pet: adapter.id, petId: pet.id }))); },
          },
            h("span", { className: "dsh-golem-dot" + (adapter.online ? " is-on" : " is-err") }),
            h("div", { className: "dsh-golem-pet__main" },
              h("span", { className: "dsh-golem-pet__name" }, pet.name + (selected ? "（当前）" : "")),
              h("span", { className: "dsh-golem-pet__meta" },
                adapter.label + " · " + (adapter.online ? (adapter.provisional ? "在线（待激活）" : "在线") : (adapter.error || "离线")) + " · display=" + (pet.display || "both"))
            )
          ));
        }
      }

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "显示器（桌宠）"),
          h("span", { className: "dsh-golem-region__badge" + (currentPet ? "" : " is-off") },
            currentPet ? (currentPet.name + " · 在线") : "未连接")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-hint" }, "桌宠只是脸和嘴：负责气泡、动作、朗读；不参与思考、不持有记忆。扫描只做只读探活，不改桌宠。"),
          error ? h("div", { className: "dsh-golem__status is-error" }, error) : null,
          rows.length ? h("div", { className: "dsh-golem-pets" }, rows) : h("div", { className: "dsh-golem-hint" }, "还没有扫描到桌宠。"),
          h("div", { className: "dsh-golem-row" },
            h("button", { className: "dsh-golem-btn", disabled: busy, onClick: () => run(() => golemApi("/scan", { method: "POST" })) }, "重新扫描"),
            h("button", { className: "dsh-golem-btn", disabled: busy, onClick: () => run(() => golemApi("/clear", { method: "POST" })) }, "收起气泡"),
            h("input", { className: "dsh-golem-input", value: text, onChange: (e) => setText(e.target.value), placeholder: "让她说一句…" }),
            h("button", { className: "dsh-golem-btn is-primary", disabled: busy || !text.trim(), onClick: () => run(() => golemApi("/say", jsonPost({ text, speak: true }))) }, "说")
          ),
          h("div", { className: "dsh-golem-sep" }),
          h("div", { className: "dsh-golem-row" },
            h("span", { className: "dsh-golem-hint" },
              "驱动器：" + (loop.running ? ("第 " + loop.turns + " 轮进行中") : (loop.paused ? "已暂停" : "空闲")) +
              " · 累计 " + (loop.turns || 0) + " 轮" + (loop.lastReason ? (" · 上次：" + loop.lastReason) : "")),
            h("button", { className: "dsh-golem-btn", disabled: busy, onClick: () => run(() => golemApi("/loop", jsonPost({ action: "start" }))) }, "开始一轮"),
            h("button", { className: "dsh-golem-btn", disabled: busy, onClick: () => run(() => golemApi("/loop", jsonPost({ action: "stop" }))) }, "停止"),
            h("button", { className: "dsh-golem-btn", disabled: busy, onClick: () => run(() => golemApi("/loop", jsonPost({ action: "reset" }))) }, "重置")
          ),
          h("div", { className: "dsh-golem-hint" }, "接口：GET /golem/api/state · POST /golem/api/say · 事件：golem/*")
        )
      );
    }

    // 身体构成：显示每个槽里谁在线、谁只是安装未启用；换脑 = 停用旧认知 + 启用新认知。
    const DEFAULT_ORGAN_SLOTS = [
      { slot: "vision", name: "视觉" },
      { slot: "hearing", name: "听觉" },
      { slot: "cognition", name: "认知" },
      { slot: "language", name: "语言" },
      { slot: "action", name: "行动" },
      { slot: "reflection", name: "反思" },
    ].map((item) => ({ ...item, filled: false, id: "", interfaceVersion: null, capabilities: {}, negotiation: null }));

    function OrganRegion() {
      const [organs, setOrgans] = useState(DEFAULT_ORGAN_SLOTS);
      const [installed, setInstalled] = useState([]);
      const [states, setStates] = useState({});
      const [error, setError] = useState(null);
      const [collapsed, setCollapsed] = useState(false);

      const load = useCallback(async () => {
        try {
          const data = await golemApi("/organs");
          setOrgans(data.organs && data.organs.length ? data.organs : DEFAULT_ORGAN_SLOTS);
          setInstalled(data.installed || []);
          setStates(data.states || {});
          setError(null);
        } catch (e) {
          setOrgans(DEFAULT_ORGAN_SLOTS);
          setError((e && e.message) ? e.message : String(e));
        }
      }, []);

      useEffect(() => {
        load();
        const timer = setInterval(load, 8000);
        return () => clearInterval(timer);
      }, [load]);

      const filled = organs.filter((item) => item.filled).length;
      const installedFor = (slot) => installed.filter((item) => item.slot === slot);
      const toggleOrgan = async (slot, enabled) => {
        try {
          await golemApi("/organ-state", jsonPost({ slot, enabled }));
          await load();
        } catch (e) {
          setError((e && e.message) ? e.message : String(e));
        }
      };

      return h("section", { className: "dsh-golem-region" },
        h("button", { type: "button", className: "dsh-golem-region__head", onClick: () => setCollapsed((c) => !c) },
          h("span", { className: "dsh-golem-region__chev" }, collapsed ? "\u25B8" : "\u25BE"),
          h("span", { className: "dsh-golem-region__title" }, "身体构成"),
          h("span", { className: "dsh-golem-region__badge" + (filled >= 6 ? "" : " is-off") }, filled + " / 6 已接入")
        ),
        !collapsed && h("div", { className: "dsh-golem-region__body" },
          h("div", { className: "dsh-golem-hint" }, "每个器官的启停都由 Golems 统一控制；关闭只是停止处理，不卸载插件。换认知 = 换人：记忆随认知器官走，不自动迁移。"),
          error ? h("div", { className: "dsh-golem__status is-error" }, error) : null,
          organs.map((item) => {
            const candidates = installedFor(item.slot);
            const online = item.filled;
            const meta = online
              ? item.interfaceVersion + " · " + Object.entries(item.capabilities || {}).filter(([, v]) => v === true).map(([k]) => k).join(" / ")
              : candidates.length
                ? "已安装未启用：" + candidates.map((c) => c.id + (c.version ? " " + c.version : "")).join(" / ") + "（去 设置 → 插件 启用）"
                : "未安装（去 设置 → 插件 安装对应器官）";
            return h("div", { className: "dsh-golem-pet", key: item.slot },
              h("span", { className: "dsh-golem-dot" + (online ? " is-on" : " is-err") }),
              h("div", { className: "dsh-golem-pet__main" },
                h("span", { className: "dsh-golem-pet__name" }, item.name + " · " + (online ? item.id : candidates.length ? "已安装" : "空")),
                h("span", { className: "dsh-golem-pet__meta" }, meta),
                online && item.negotiation && item.negotiation.degraded
                  ? h("span", { className: "dsh-golem-pet__meta" },
                      "降级：缺 " + [...(item.negotiation.missingOptional || []), ...(item.negotiation.missingServices || [])].join(", "))
                  : null
              ),
              h("label", { className: "dsh-golem-organ-switch", title: "由 Golems 控制" },
                h("input", {
                  type: "checkbox",
                  checked: states[item.slot] !== false,
                  disabled: !online,
                  onChange: (e) => toggleOrgan(item.slot, e.target.checked),
                }),
                h("i"),
                h("span", null, states[item.slot] === false ? "已关闭" : "运行中")
              )
            );
          }),
          h("div", { className: "dsh-golem-hint" }, "接口：GET /golem/api/organs · 事件：golem/organ/attached | detached | negotiated")
        )
      );
    }

    // Golems 设置页：顶部总控 + 显示器 + 身体构成 + 插槽渲染的器官面板
    function GolemsPage(props) {
      const settings = props.settings;
      const renderSlot = props.renderSlot;
      return h("div", { className: "dsh-golem" },
        h("div", { className: "dsh-golem__header" },
          h("h2", { className: "dsh-golem__title" }, "Golems"),
          h("p", { className: "dsh-golem__subtitle" }, "戈莱姆 · 类人闭环智能体：六个器官位由可替换插件接入。点击区域标题可折叠；面板只显示真正接入的器官，空位在「身体构成」里标出。")
        ),
        h(ManagerRegion, { settings: settings }),
        h(OrganRegion, {}),
        h(DisplayRegion, {}),
        h("div", { className: "dsh-golem__slot" },
          renderSlot ? renderSlot(GOLEM_MODULE_SLOT, {}) : null
        )
      );
    }

    // ── browser 半边 apply ────────────────────────────────────────────────
    const inject = ["slots", "remote", "remote.settings"];

    function apply(ctx) {
      const settings = ctx.remote.settings;

      // 空实现的内置模块不再注册面板：六个 role 仍保留为插槽与配置位，
      // 面板只由真正接入的器官（听觉/认知/语言/反思）自己注册。
      // 2) 注册 Golems 设置页，并声明 golem.module 子插槽（list/root）。
      //    先 inject 后 declare 是允许的：声明时会通知已订阅的贡献者完成注册。
      ctx.slots.inject("settings.section", () => ctx.slots.register({
        name: "settings.section",
        id: GOLEM_SECTION_ID,
        order: 50,
        label: () => "Golems",
        children: {
          [GOLEM_MODULE_SLOT]: { kind: "list", scope: "root" },
        },
      }, (props) => h(GolemsPage, { settings: settings, renderSlot: props.renderSlot })));
    }

    exports.GOLEM_NS = GOLEM_NS;
    exports.GOLEM_SECTION_ID = GOLEM_SECTION_ID;
    exports.GOLEM_MODULE_SLOT = GOLEM_MODULE_SLOT;
    exports.BUILTIN_PRIORITY = BUILTIN_PRIORITY;
    exports.ROLE_ORDERS = ROLE_ORDERS;
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});

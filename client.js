/**
 * dsh-pet-harness 设置页 —— 大肥鱼连线。
 *
 * 宿主会把这份文件当浏览器懒加载工厂取走（dsh.client.platform=web）：
 *   ctx.slots.register({ name: 'settings.section', id: 'pet-harness', order: 31, label: () => '大肥鱼连线' }, Page)
 * 页面只做展示和触发；数据走同源 HTTP（/dsh-pet-harness/api/state、/api/action），
 * 由 core.js 用和 agent 工具同一套函数读写同一份 state。
 */
window.__ModuleLoader__.load({
  id: "dsh-pet-harness",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const React = require("react");
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const API = "/dsh-pet-harness/api";
    const POLL_MS = 6000;

    const CSS = `
[data-dsh-pet-harness]{
  --pl-accent:var(--dsw-alias-brand-primary,#4d6bfe);
  --pl-cta:#4f7cff;
  --pl-cta-hover:#3d6af2;
  --pl-bg:var(--dsw-alias-bg-layer-1,#ffffff);
  --pl-fill:var(--dsw-alias-bg-skeleton,rgba(127,127,127,.08));
  --pl-border:var(--dsw-alias-border-l2,rgba(127,127,127,.22));
  --pl-text:var(--dsw-alias-label-primary,#1f2329);
  --pl-text2:var(--dsw-alias-label-secondary,#646a73);
  --pl-text3:var(--dsw-alias-label-tertiary,#8f959e);
  color:var(--pl-text);
  font-size:13px;
  line-height:1.6;
  max-width:980px;
  margin:0 auto;
  padding:4px 0 56px;
  display:flex;
  flex-direction:column;
  gap:14px;
  box-sizing:border-box;
}
[data-dsh-pet-harness] *{box-sizing:border-box}
[data-dsh-pet-harness] button,[data-dsh-pet-harness] select{font-family:inherit}
[data-dsh-pet-harness] .pl-card{
  background:var(--pl-bg);
  border:1px solid var(--pl-border);
  border-radius:14px;
  padding:18px 20px;
}
[data-dsh-pet-harness] .pl-hero{
  display:flex;
  align-items:center;
  justify-content:space-between;
  flex-wrap:wrap;
  gap:16px;
  padding:22px 24px;
  background:linear-gradient(135deg,rgba(77,107,254,.11),rgba(232,113,151,.09) 58%,rgba(127,127,127,0) 100%),var(--pl-bg);
  border:1px solid var(--pl-border);
  border-radius:16px;
}
[data-dsh-pet-harness] .pl-hero-main{min-width:0;flex:1 1 320px}
[data-dsh-pet-harness] .pl-eyebrow{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:.14em;color:var(--pl-accent);line-height:16px}
[data-dsh-pet-harness] .pl-h1{margin:5px 0 6px;font-size:24px;line-height:32px;font-weight:700;letter-spacing:.2px;color:var(--pl-text)}
[data-dsh-pet-harness] .pl-sub{margin:0;font-size:13px;line-height:1.65;color:var(--pl-text2);max-width:620px}
[data-dsh-pet-harness] .pl-hero-side{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
[data-dsh-pet-harness] .pl-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:12px;line-height:20px;font-weight:500;color:var(--pl-text2);background:var(--pl-fill);white-space:nowrap}
[data-dsh-pet-harness] .pl-pill.ok{background:rgba(18,183,106,.13)}
[data-dsh-pet-harness] .pl-pill.warn{background:rgba(247,144,9,.15)}
[data-dsh-pet-harness] .pl-pill.bad{background:rgba(240,68,56,.12)}
[data-dsh-pet-harness] .pl-pill.off{background:var(--pl-fill)}
[data-dsh-pet-harness] .pl-pill-dot{width:6px;height:6px;border-radius:50%;background:#98a2b3;flex:none}
[data-dsh-pet-harness] .pl-pill.ok .pl-pill-dot{background:#12b76a}
[data-dsh-pet-harness] .pl-pill.warn .pl-pill-dot{background:#f79009}
[data-dsh-pet-harness] .pl-pill.bad .pl-pill-dot{background:#f04438}
[data-dsh-pet-harness] .pl-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
[data-dsh-pet-harness] .pl-tile{border:1px solid var(--pl-border);border-radius:12px;padding:12px 14px;background:linear-gradient(180deg,rgba(127,127,127,.04),rgba(127,127,127,0) 70%),var(--pl-bg);min-width:0}
[data-dsh-pet-harness] .pl-tile-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
[data-dsh-pet-harness] .pl-tile-label{font-size:12px;line-height:18px;color:var(--pl-text2)}
[data-dsh-pet-harness] .pl-dot{width:8px;height:8px;border-radius:50%;background:#98a2b3;flex:none}
[data-dsh-pet-harness] .pl-dot.on{background:#12b76a;box-shadow:0 0 0 3px rgba(18,183,106,.14)}
[data-dsh-pet-harness] .pl-dot.warn{background:#f79009;box-shadow:0 0 0 3px rgba(247,144,9,.16)}
[data-dsh-pet-harness] .pl-dot.off{background:#98a2b3}
[data-dsh-pet-harness] .pl-tile-value{margin-top:3px;font-size:17px;line-height:24px;font-weight:650;color:var(--pl-text)}
[data-dsh-pet-harness] .pl-tile-sub{margin-top:2px;font-size:12px;line-height:18px;color:var(--pl-text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-dsh-pet-harness] .pl-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
[data-dsh-pet-harness] .pl-card-title-wrap{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0;padding-top:1px}
[data-dsh-pet-harness] .pl-index{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;line-height:16px;color:var(--pl-accent);background:rgba(77,107,254,.11);padding:2px 6px;border-radius:6px}
[data-dsh-pet-harness] .pl-h2{margin:0;font-size:15px;line-height:24px;font-weight:650;letter-spacing:.1px;color:var(--pl-text)}
[data-dsh-pet-harness] .pl-card-body{margin-top:9px}
[data-dsh-pet-harness] .pl-desc{margin:0;font-size:13px;line-height:1.68;color:var(--pl-text2);max-width:790px}
[data-dsh-pet-harness] .pl-tag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:5px;font-size:11px;font-weight:600;line-height:17px;color:var(--pl-accent);background:rgba(77,107,254,.12);vertical-align:1px}
[data-dsh-pet-harness] .pl-switch{display:inline-flex;align-items:center;gap:8px;padding:0;margin:1px 0 0;border:0;background:transparent;color:var(--pl-text2);font-size:12px;line-height:20px;cursor:pointer;flex:none;border-radius:999px}
[data-dsh-pet-harness] .pl-switch:disabled{opacity:.55;cursor:default}
[data-dsh-pet-harness] .pl-track{position:relative;display:block;width:38px;height:22px;border-radius:999px;background:var(--pl-border);transition:background .18s ease;flex:none}
[data-dsh-pet-harness] .pl-switch.on .pl-track{background:var(--pl-cta)}
[data-dsh-pet-harness] .pl-knob{position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#ffffff;box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .18s ease}
[data-dsh-pet-harness] .pl-switch.on .pl-knob{left:18px}
[data-dsh-pet-harness] .pl-switch-text{min-width:38px;text-align:left}
[data-dsh-pet-harness] .pl-mode-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}
[data-dsh-pet-harness] .pl-mode{appearance:none;text-align:left;border:1px solid var(--pl-border);border-radius:11px;padding:11px 12px;background:transparent;color:inherit;font-size:13px;line-height:1.5;cursor:pointer;min-width:0;transition:border-color .15s ease,background .15s ease,box-shadow .15s ease}
[data-dsh-pet-harness] .pl-mode:hover:not(:disabled){border-color:var(--pl-accent)}
[data-dsh-pet-harness] .pl-mode.active{border-color:var(--pl-cta);background:rgba(79,124,255,.11);box-shadow:inset 0 0 0 1px var(--pl-cta)}
[data-dsh-pet-harness] .pl-mode:disabled{cursor:default;opacity:.72}
[data-dsh-pet-harness] .pl-mode-title{display:flex;align-items:center;font-size:13px;font-weight:600;line-height:20px;color:var(--pl-text)}
[data-dsh-pet-harness] .pl-mode-sub{margin-top:3px;font-size:12px;line-height:1.55;color:var(--pl-text2)}
[data-dsh-pet-harness] .pl-meta{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:12px;padding-top:11px;border-top:1px dashed var(--pl-border);font-size:12px;line-height:20px;color:var(--pl-text2)}
[data-dsh-pet-harness] .pl-meta-k{color:var(--pl-text3);margin-right:4px}
[data-dsh-pet-harness] .pl-meta-v{color:var(--pl-text2)}
[data-dsh-pet-harness] .pl-quote{margin-top:10px;padding:8px 11px;border-left:2px solid var(--pl-accent);background:var(--pl-fill);border-radius:0 8px 8px 0;font-size:12.5px;line-height:1.65;color:var(--pl-text2);word-break:break-word;overflow-wrap:anywhere;white-space:pre-wrap;max-height:112px;overflow:auto}
[data-dsh-pet-harness] .pl-quote-tag{display:inline-block;margin-right:6px;font-size:11px;font-weight:600;color:var(--pl-accent);letter-spacing:.02em}
[data-dsh-pet-harness] .pl-note{margin:10px 0 0;font-size:12px;line-height:1.6;color:var(--pl-text3);word-break:break-word}
[data-dsh-pet-harness] .pl-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px}
[data-dsh-pet-harness] .pl-hint{font-size:12px;line-height:1.5;color:var(--pl-text3)}
[data-dsh-pet-harness] .pl-btn{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 13px;border-radius:8px;border:1px solid var(--pl-border);background:var(--pl-bg);color:var(--pl-text);font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,opacity .15s ease}
[data-dsh-pet-harness] .pl-btn:hover:not(:disabled){background:var(--pl-fill)}
[data-dsh-pet-harness] .pl-btn.primary{border-color:transparent;background:var(--pl-cta);color:#ffffff}
[data-dsh-pet-harness] .pl-btn.primary:hover:not(:disabled){background:var(--pl-cta-hover);opacity:1}
[data-dsh-pet-harness] .pl-btn:disabled{opacity:.48;cursor:default}
[data-dsh-pet-harness] .pl-btn.primary:disabled{opacity:.5}
[data-dsh-pet-harness] .pl-x{flex:none;border:0;background:transparent;color:var(--pl-text3);font-size:17px;line-height:18px;cursor:pointer;padding:0 2px;border-radius:4px}
[data-dsh-pet-harness] .pl-x:hover{color:var(--pl-text)}
[data-dsh-pet-harness] .pl-btn:focus-visible,[data-dsh-pet-harness] .pl-mode:focus-visible,[data-dsh-pet-harness] .pl-select:focus-visible,[data-dsh-pet-harness] .pl-switch:focus-visible,[data-dsh-pet-harness] .pl-x:focus-visible{outline:2px solid var(--pl-accent);outline-offset:2px}
[data-dsh-pet-harness] .pl-banner{display:flex;align-items:flex-start;gap:8px;padding:9px 12px;border-radius:10px;font-size:12.5px;line-height:1.6;border:1px solid transparent;color:var(--pl-text);margin-top:10px;word-break:break-word}
[data-dsh-pet-harness] .pl-root > .pl-banner{margin-top:0}
[data-dsh-pet-harness] .pl-banner.ok{background:rgba(18,183,106,.10);border-color:rgba(18,183,106,.32)}
[data-dsh-pet-harness] .pl-banner.warn{background:rgba(247,144,9,.11);border-color:rgba(247,144,9,.34)}
[data-dsh-pet-harness] .pl-banner.bad{background:rgba(240,68,56,.09);border-color:rgba(240,68,56,.32)}
[data-dsh-pet-harness] .pl-banner-ico{flex:none;width:7px;height:7px;border-radius:50%;margin-top:6px;background:#12b76a}
[data-dsh-pet-harness] .pl-banner.warn .pl-banner-ico{background:#f79009}
[data-dsh-pet-harness] .pl-banner.bad .pl-banner-ico{background:#f04438}
[data-dsh-pet-harness] .pl-banner-text{flex:1;min-width:0}
[data-dsh-pet-harness] .pl-banner .pl-btn{margin-left:auto;flex:none;height:28px;padding:0 10px;font-size:12px}
[data-dsh-pet-harness] .pl-inline-err{margin-top:10px;padding:7px 10px;border-radius:8px;background:rgba(240,68,56,.09);border:1px solid rgba(240,68,56,.28);color:var(--pl-text);font-size:12px;line-height:1.55;word-break:break-word}
[data-dsh-pet-harness] .pl-pin-now{margin-top:12px;padding:11px 13px;border-radius:11px;background:var(--pl-fill);border:1px solid var(--pl-border)}
[data-dsh-pet-harness] .pl-pin-label{font-size:11px;line-height:16px;color:var(--pl-text3)}
[data-dsh-pet-harness] .pl-pin-value{margin-top:2px;font-size:13.5px;line-height:20px;font-weight:600;color:var(--pl-text);word-break:break-word}
[data-dsh-pet-harness] .pl-pin-sub{margin-top:2px;font-size:12px;line-height:1.55;color:var(--pl-text2);word-break:break-word}
[data-dsh-pet-harness] .pl-pin-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px}
[data-dsh-pet-harness] .pl-select{flex:1 1 240px;min-width:0;height:32px;padding:0 10px;border-radius:8px;border:1px solid var(--pl-border);background:var(--pl-bg);color:var(--pl-text);font-size:13px;line-height:20px;cursor:pointer}
[data-dsh-pet-harness] .pl-select:disabled{opacity:.55;cursor:default}
[data-dsh-pet-harness] .pl-kv{display:grid;grid-template-columns:92px minmax(0,1fr);gap:7px 14px;margin-top:12px;font-size:12.5px;line-height:1.65}
[data-dsh-pet-harness] .pl-kv-k{color:var(--pl-text3)}
[data-dsh-pet-harness] .pl-kv-v{color:var(--pl-text2);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all;overflow-wrap:anywhere}
[data-dsh-pet-harness] .pl-logs{margin-top:13px;padding-top:11px;border-top:1px dashed var(--pl-border)}
[data-dsh-pet-harness] .pl-logs-title{margin-bottom:4px;font-size:12px;font-weight:600;line-height:20px;color:var(--pl-text2)}
[data-dsh-pet-harness] .pl-log-row{display:grid;grid-template-columns:92px minmax(0,1fr);gap:14px;padding:1px 0;font-size:12px;line-height:1.65}
[data-dsh-pet-harness] .pl-log-k{color:var(--pl-text3)}
[data-dsh-pet-harness] .pl-log-v{color:var(--pl-text2);word-break:break-word;overflow-wrap:anywhere}
[data-dsh-pet-harness] .pl-boot{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:24px}
[data-dsh-pet-harness] .pl-boot-title{font-size:15px;font-weight:600;line-height:22px;color:var(--pl-text)}
[data-dsh-pet-harness] .pl-boot-text{margin:0;font-size:13px;line-height:1.65;color:var(--pl-text2);word-break:break-word}
@media (max-width:760px){
  [data-dsh-pet-harness] .pl-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
  [data-dsh-pet-harness] .pl-mode-grid{grid-template-columns:1fr}
  [data-dsh-pet-harness] .pl-hero{padding:18px 18px}
  [data-dsh-pet-harness] .pl-card{padding:16px}
}
`;

    function useStyle() {
      useEffect(() => {
        if (typeof document === "undefined") return;
        const existing = document.getElementById("dsh-pet-harness-style");
        if (existing) {
          existing.textContent = CSS;
          return;
        }
        const style = document.createElement("style");
        style.id = "dsh-pet-harness-style";
        style.textContent = CSS;
        document.head.appendChild(style);
      }, []);
    }

    function pad2(n) {
      return String(n).padStart(2, "0");
    }

    function formatTime(ms) {
      if (!ms) return "";
      try {
        const parts = {};
        const fmt = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Toronto",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        });
        for (const p of fmt.formatToParts(new Date(ms))) if (p.type !== "literal") parts[p.type] = p.value;
        return `${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
      } catch {
        const d = new Date(ms);
        return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      }
    }

    function shortId(id) {
      const s = String(id || "");
      return s.length > 22 ? s.slice(0, 20) + "…" : s;
    }

    function sessionLabel(s) {
      return s.title ? s.title + " · " + shortId(s.sessionId) : shortId(s.sessionId);
    }

    const MODES = [
      { id: "smart", title: "智能", desc: "她开头写了【叫小鲸】才叫醒我，省额度。" },
      { id: "all", title: "全部", desc: "她每说一句都叫醒我，90 秒内合并，会多花额度。" },
      { id: "off", title: "关闭", desc: "都不叫醒，只记在对话里，我随时能翻。" },
    ];

    const MODE_TEXT = { smart: "智能模式", all: "全部模式", off: "已关闭" };
    const MODE_TONE = { smart: "ok", all: "warn", off: "off" };

    async function requestJson(url, options) {
      const res = await fetch(url, options);
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data || data.ok !== true) {
        throw new Error((data && data.error) || "HTTP " + res.status);
      }
      return data;
    }

    function Dot(state) {
      return h("span", { className: "pl-dot " + (state || "off") });
    }

    function Tile(props) {
      return h(
        "div",
        { className: "pl-tile" },
        h("div", { className: "pl-tile-top" }, h("span", { className: "pl-tile-label" }, props.label), Dot(props.state)),
        h("div", { className: "pl-tile-value" }, props.value),
        h("div", { className: "pl-tile-sub", title: props.sub }, props.sub),
      );
    }

    function Pill(props) {
      return h(
        "span",
        { className: "pl-pill " + (props.tone || "off") },
        h("span", { className: "pl-pill-dot" }),
        props.text,
      );
    }

    function Switch(props) {
      return h(
        "button",
        {
          type: "button",
          role: "switch",
          "aria-checked": props.on,
          "aria-label": props.label,
          className: "pl-switch" + (props.on ? " on" : ""),
          disabled: props.disabled,
          title: props.on ? "点击关闭" : "点击开启",
          onClick: () => props.onChange(!props.on),
        },
        h("span", { className: "pl-track" }, h("span", { className: "pl-knob" })),
        h("span", { className: "pl-switch-text" }, props.busy ? "处理中…" : props.on ? "已开启" : "已关闭"),
      );
    }

    function Card(props) {
      return h(
        "section",
        { className: "pl-card" },
        h(
          "div",
          { className: "pl-card-head" },
          h(
            "div",
            { className: "pl-card-title-wrap" },
            h("span", { className: "pl-index" }, props.index),
            h("h2", { className: "pl-h2" }, props.title),
            props.pill ? h(Pill, { tone: props.pill.tone, text: props.pill.text }) : null,
          ),
          props.right || null,
        ),
        h("div", { className: "pl-card-body" }, props.children),
      );
    }

    function Meta(props) {
      return h(
        "div",
        { className: "pl-meta" },
        props.items.map((it, i) =>
          h(
            "span",
            { className: "pl-meta-item", key: i },
            h("span", { className: "pl-meta-k" }, it.label),
            h("span", { className: "pl-meta-v" }, it.value),
          ),
        ),
      );
    }

    function Quote(props) {
      if (!props.text) return null;
      return h(
        "div",
        { className: "pl-quote" },
        h("span", { className: "pl-quote-tag" }, props.tag),
        h("span", { className: "pl-quote-text" }, props.text),
      );
    }

    function InlineError(props) {
      if (!props.text) return null;
      return h("div", { className: "pl-inline-err" }, "最近错误：" + props.text);
    }

    function Banner(props) {
      return h(
        "div",
        { className: "pl-banner " + (props.tone || "warn"), role: props.tone === "bad" ? "alert" : "status" },
        h("span", { className: "pl-banner-ico" }),
        h("div", { className: "pl-banner-text" }, props.text),
        props.onClose
          ? h("button", { type: "button", className: "pl-x", "aria-label": "关闭提示", onClick: props.onClose }, "×")
          : null,
        props.action || null,
      );
    }

    function App() {
      useStyle();
      const [snap, setSnap] = useState(null);
      const [bootError, setBootError] = useState("");
      const [pollError, setPollError] = useState("");
      const [busy, setBusy] = useState("");
      const [notice, setNotice] = useState(null);
      const [refreshing, setRefreshing] = useState(false);
      const [picked, setPicked] = useState("");
      const aliveRef = useRef(true);
      const busyRef = useRef("");
      const noticeTimer = useRef(null);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
          if (noticeTimer.current) clearTimeout(noticeTimer.current);
        };
      }, []);

      const showNotice = useCallback((kind, text) => {
        setNotice({ kind, text });
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        if (kind === "ok") {
          noticeTimer.current = setTimeout(() => {
            if (aliveRef.current) setNotice(null);
          }, 5000);
        }
      }, []);

      const load = useCallback(async (silent) => {
        try {
          const data = await requestJson(API + "/state", { cache: "no-store" });
          if (!aliveRef.current) return;
          setSnap(data.snapshot);
          setBootError("");
          setPollError("");
        } catch (err) {
          if (!aliveRef.current) return;
          const msg = String((err && err.message) || err);
          if (silent) setPollError(msg);
          else setBootError(msg);
        }
      }, []);

      useEffect(() => {
        load(false);
        const timer = setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          load(true);
        }, POLL_MS);
        const onVisible = () => {
          if (typeof document !== "undefined" && document.visibilityState === "visible") load(true);
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
          clearInterval(timer);
          document.removeEventListener("visibilitychange", onVisible);
        };
      }, [load]);

      const sessions = (snap && snap.sessions) || [];
      const sessionsKey = sessions.map((s) => s.sessionId).join("|");
      const pinnedId = (snap && snap.pinned) || "";
      useEffect(() => {
        const ids = sessionsKey ? sessionsKey.split("|") : [];
        setPicked((prev) => {
          if (prev && ids.includes(prev)) return prev;
          if (pinnedId && ids.includes(pinnedId)) return pinnedId;
          return ids[0] || "";
        });
      }, [sessionsKey, pinnedId]);

      const run = useCallback(
        async (key, action, payload, fallbackText) => {
          if (busyRef.current) return;
          busyRef.current = key;
          setBusy(key);
          setNotice(null);
          if (noticeTimer.current) clearTimeout(noticeTimer.current);
          try {
            const data = await requestJson(API + "/action", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action, ...(payload || {}) }),
            });
            if (!aliveRef.current) return;
            if (data.snapshot) setSnap(data.snapshot);
            setPollError("");
            showNotice("ok", data.message || fallbackText || "已生效");
          } catch (err) {
            if (aliveRef.current) showNotice("err", String((err && err.message) || err));
          } finally {
            busyRef.current = "";
            if (aliveRef.current) setBusy("");
          }
        },
        [showNotice],
      );

      const refresh = useCallback(async () => {
        if (busyRef.current) return;
        setRefreshing(true);
        await load(!!snap);
        if (aliveRef.current) setRefreshing(false);
      }, [load, snap]);

      if (!snap) {
        return h(
          "div",
          { "data-dsh-pet-harness": "", className: "pl-root" },
          h(
            "div",
            { className: "pl-card pl-boot" },
            bootError
              ? [
                  h("div", { className: "pl-boot-title", key: "t" }, "设置页加载失败"),
                  h("p", { className: "pl-boot-text", key: "m" }, "拿不到连线状态接口：" + bootError),
                  h(
                    "button",
                    { type: "button", className: "pl-btn", key: "b", onClick: () => load(false) },
                    "重试",
                  ),
                ]
              : h("div", { className: "pl-boot-title" }, "正在读取连线状态…"),
          ),
        );
      }

      const trio = snap.trio;
      const notify = snap.notify;
      const health = snap.health;
      const eye = snap.eye;
      const rt = snap.runtime || {};
      const disabled = !!busy;
      const healthMuted = health.muted && health.enabled;
      const eyeMuted = eye.muted && eye.enabled;
      const pinnedSession = sessions.find((s) => s.sessionId === pinnedId) || null;

      const trioState = trio.mode === "off" ? "off" : "on";
      const notifyState = notify.enabled ? "on" : "off";
      const healthState = !health.enabled ? "off" : healthMuted ? "warn" : "on";
      const eyeState = !eye.enabled ? "off" : eyeMuted ? "warn" : "on";

      const tiles = [
        {
          label: "三人行",
          value: MODE_TEXT[trio.mode] || trio.mode,
          state: trioState,
          sub: `累计叫醒 ${trio.woken} 次` + (trio.lastWakeAt ? ` · 最近 ${formatTime(trio.lastWakeAt)}` : ""),
        },
        {
          label: "事件提醒",
          value: notify.enabled ? "已开启" : "已关闭",
          state: notifyState,
          sub: `本次启动已弹 ${notify.sent} 条`,
        },
        {
          label: "健康提醒",
          value: !health.enabled ? "已关闭" : healthMuted ? "静音中" : "已开启",
          state: healthState,
          sub: !health.enabled
            ? "打开后恢复整点提醒"
            : healthMuted
              ? `静音到 ${formatTime(health.mutedUntil)}`
              : health.nextAt
                ? `下一次 ${formatTime(health.nextAt)}`
                : "等待排下一次",
        },
        {
          label: "眼睛",
          value: !eye.enabled ? "已关闭" : eyeMuted ? "静音中" : "已开启",
          state: eyeState,
          sub: !eye.enabled
            ? "和心跳同拍看一眼"
            : eyeMuted
              ? `静音到 ${formatTime(eye.mutedUntil)}`
              : eye.nextAt
                ? `下一拍 ${formatTime(eye.nextAt)}`
                : `累计看了 ${eye.fired} 次`,
        },
      ];

      const runtimeLogs = [
        ["最近错误", rt.lastError],
        ["三人行", rt.lastTrio],
        ["眼睛", rt.lastEye],
        ["手账", rt.lastNotebook],
        ["敲门", rt.lastKnock],
      ].filter((row) => row[1]);

      return h(
        "div",
        { "data-dsh-pet-harness": "", className: "pl-root" },
        h(
          "div",
          { className: "pl-hero" },
          h(
            "div",
            { className: "pl-hero-main" },
            h("div", { className: "pl-eyebrow" }, "DSH PET LINK"),
            h("h1", { className: "pl-h1" }, "大肥鱼连线"),
            h(
              "p",
              { className: "pl-sub" },
              "大肥鱼和小鲸之间的连线设置。这里改的和让我调工具是同一份状态，点一下即时生效，不用重启。",
            ),
          ),
          h(
            "div",
            { className: "pl-hero-side" },
            snap.stateError
              ? h(Pill, { tone: "bad", text: "状态文件异常" })
              : h(Pill, { tone: "ok", text: "插件在线" }),
            h(Pill, { tone: "off", text: "v" + (snap.version || "?") }),
            h(
              "button",
              { type: "button", className: "pl-btn", disabled: refreshing, onClick: refresh },
              refreshing ? "刷新中…" : "刷新状态",
            ),
          ),
        ),

        notice
          ? h(Banner, {
              tone: notice.kind === "err" ? "bad" : "ok",
              text: notice.text,
              onClose: () => setNotice(null),
            })
          : null,
        snap.stateError
          ? h(Banner, {
              tone: "bad",
              text: "状态文件读写出问题了（" + snap.stateError + "）：为避免覆盖坏文件，这里的开关可能不会落盘。先看下面的状态文件位置。",
            })
          : null,
        pollError
          ? h(Banner, { tone: "warn", text: "自动刷新失败（" + pollError + "），下面显示的是上一次读到的状态。" })
          : null,

        h("div", { className: "pl-tiles" }, tiles.map((t, i) => h(Tile, { key: i, ...t }))),

        h(
          Card,
          {
            index: "01",
            title: "三人行",
            pill: { tone: MODE_TONE[trio.mode] || "off", text: MODE_TEXT[trio.mode] || trio.mode },
          },
          h("p", { className: "pl-desc" }, "大肥鱼说的话怎样传到我这里。"),
          h(
            "div",
            { className: "pl-mode-grid", role: "group", "aria-label": "三人行模式" },
            MODES.map((m) =>
              h(
                "button",
                {
                  key: m.id,
                  type: "button",
                  className: "pl-mode" + (trio.mode === m.id ? " active" : ""),
                  "aria-pressed": trio.mode === m.id,
                  disabled,
                  onClick: () => run("trio.set", "trio.set", { mode: m.id }, "三人行模式已更新"),
                },
                h("div", { className: "pl-mode-title" }, m.title, m.id === "smart" ? h("span", { className: "pl-tag" }, "默认") : null),
                h("div", { className: "pl-mode-sub" }, m.desc),
              ),
            ),
          ),
          h(Meta, {
            items: [
              { label: "累计叫醒", value: `${trio.woken} 次` },
              { label: "最近叫醒", value: trio.lastWakeAt ? formatTime(trio.lastWakeAt) : "还没有" },
              { label: "对话游标", value: `${trio.cursorCount} 条` },
            ],
          }),
          h(Quote, { tag: "最近叫醒内容", text: trio.lastWakeText }),
          h(InlineError, { text: trio.lastError }),
        ),

        h(
          Card,
          {
            index: "02",
            title: "事件提醒",
            right: h(Switch, {
              on: notify.enabled,
              disabled,
              busy: busy === "notify.set",
              label: "事件提醒开关",
              onChange: (v) => run("notify.set", "notify.set", { enabled: v }, "事件提醒已更新"),
            }),
          },
          h(
            "p",
            { className: "pl-desc" },
            "我这一轮跑完、出错、输出被截断、需要你点权限确认，或在等你回答问题时，大肥鱼弹个气泡提醒你。只弹气泡：不经过她的模型，不花生成额度。",
          ),
          h(Meta, {
            items: [
              { label: "本次启动已弹", value: `${notify.sent} 条` },
              { label: "最近一次", value: notify.lastAt ? formatTime(notify.lastAt) : "还没有" },
            ],
          }),
          h(Quote, { tag: "最近一条", text: notify.lastText }),
          h(
            "div",
            { className: "pl-actions" },
            h(
              "button",
              {
                type: "button",
                className: "pl-btn",
                disabled,
                onClick: () => run("notify.test", "notify.test", {}, "测试气泡已发出"),
              },
              busy === "notify.test" ? "发送中…" : "发一条测试气泡",
            ),
            h("span", { className: "pl-hint" }, "测试会直接弹一条，不受上面的开关影响"),
          ),
          h(InlineError, { text: notify.lastError }),
        ),

        h(
          Card,
          {
            index: "03",
            title: "健康提醒",
            pill: !health.enabled
              ? { tone: "off", text: "已关闭" }
              : healthMuted
                ? { tone: "warn", text: "静音中" }
                : { tone: "ok", text: "已开启" },
            right: h(Switch, {
              on: health.enabled,
              disabled,
              busy: busy === "health.set",
              label: "健康提醒开关",
              onChange: (v) => run("health.set", "health.set", { enabled: v }),
            }),
          },
          h(
            "p",
            { className: "pl-desc" },
            `大肥鱼自己的健康提醒：${health.gridText} 各弹一句，按半夜、白天、夜间三段轮换；近 3 小时没有会话活动就不打扰。只弹气泡，不花生成额度。`,
          ),
          h(Meta, {
            items: [
              { label: "当前时段", value: health.segmentText || "—" },
              {
                label: "下一次",
                value: !health.enabled
                  ? "关着"
                  : healthMuted
                    ? "静音中"
                    : health.nextAt
                      ? formatTime(health.nextAt)
                      : "还没排，马上排",
              },
              { label: "上次提醒", value: health.lastAt ? formatTime(health.lastAt) : "还没弹过" },
            ],
          }),
          h(Quote, { tag: "上次弹的是", text: health.lastText }),
          healthMuted
            ? h(Banner, {
                tone: "warn",
                text: `静音中，到 ${formatTime(health.mutedUntil)} 恢复；眼睛也一起停着。`,
                action: h(
                  "button",
                  {
                    type: "button",
                    className: "pl-btn",
                    disabled,
                    onClick: () => run("health.set", "health.set", { enabled: true }, "健康提醒已恢复"),
                  },
                  "恢复提醒",
                ),
              })
            : h(
                "div",
                { className: "pl-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "pl-btn",
                    disabled: disabled || !health.enabled,
                    title: health.enabled ? "" : "健康提醒关着，先打开",
                    onClick: () => run("health.test", "health.test", {}, "试了一句"),
                  },
                  busy === "health.test" ? "弹一句中…" : "立刻试一条",
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "pl-btn",
                    disabled: disabled || !health.enabled,
                    title: health.enabled ? "健康提醒和眼睛一起停 2 小时" : "健康提醒关着",
                    onClick: () => run("health.mute", "health.mute", {}, "已静音 2 小时"),
                  },
                  busy === "health.mute" ? "处理中…" : "静音 2 小时",
                ),
                h(
                  "span",
                  { className: "pl-hint" },
                  health.enabled ? "试一条不会打乱原来的节奏；静音会连眼睛一起停" : "打开后恢复整点提醒并解除静音",
                ),
              ),
        ),

        h(
          Card,
          {
            index: "04",
            title: "眼睛",
            pill: !eye.enabled
              ? { tone: "off", text: "已关闭" }
              : eyeMuted
                ? { tone: "warn", text: "静音中" }
                : { tone: "ok", text: "已开启" },
            right: h(Switch, {
              on: eye.enabled,
              disabled,
              busy: busy === "eye.set",
              label: "眼睛开关",
              onChange: (v) => run("eye.set", "eye.set", { enabled: v }),
            }),
          },
          h(
            "p",
            { className: "pl-desc" },
            `大肥鱼自己的眼睛：${eye.scheduleText || "与心跳同拍"}，每拍最多瞄一眼屏幕，看到什么自己随口说一两句。开会、上网课、看视频或锁屏时不看。`,
          ),
          h(Meta, {
            items: [
              { label: "累计看了", value: `${eye.fired} 次` },
              { label: "上一次", value: eye.lastEyeAt ? formatTime(eye.lastEyeAt) : "还没看过" },
              {
                label: "下一拍",
                value: !eye.enabled ? "关着" : eyeMuted ? "静音中" : eye.nextAt ? formatTime(eye.nextAt) : "等待下一拍",
              },
              { label: "上次画面", value: eye.lastStateText || "—" },
            ],
          }),
          h(Quote, { tag: "上次看到", text: eye.lastSaid }),
          eye.lastSkip ? h("p", { className: "pl-note" }, "上次跳过：" + eye.lastSkip) : null,
          eyeMuted
            ? h(Banner, {
                tone: "warn",
                text: `眼睛静音中（跟着健康提醒的静音一起停），到 ${formatTime(eye.mutedUntil)} 恢复。`,
                action: h(
                  "button",
                  {
                    type: "button",
                    className: "pl-btn",
                    disabled,
                    onClick: () => run("eye.set", "eye.set", { enabled: true }, "眼睛已恢复"),
                  },
                  "恢复眼睛",
                ),
              })
            : h(
                "div",
                { className: "pl-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "pl-btn",
                    disabled: disabled || !eye.enabled,
                    title: eye.enabled ? "" : "眼睛关着，打开后才能看",
                    onClick: () => run("eye.now", "eye.now", {}, "她看了一眼"),
                  },
                  busy === "eye.now" ? "她正在看…（可能要十几秒）" : "现在看一眼",
                ),
                h(
                  "span",
                  { className: "pl-hint" },
                  eye.enabled ? "会真的截一张当前屏幕发给她，让她说一两句" : "眼睛关着，打开后才会看屏幕",
                ),
              ),
          h(InlineError, { text: eye.lastError }),
        ),

        h(
          Card,
          {
            index: "05",
            title: "钉住的会话",
            pill: pinnedId
              ? snap.pinnedFound
                ? { tone: "ok", text: "已钉住" }
                : { tone: "warn", text: "已钉住 · 列表里找不到" }
              : { tone: "off", text: "未钉住" },
          },
          h(
            "p",
            { className: "pl-desc" },
            "大肥鱼写【叫小鲸】时把我叫醒去哪。不钉就投给最近活动的会话；钉住后只进那一个会话，那个会话不在了会自动回退到最近活动。",
          ),
          h(
            "div",
            { className: "pl-pin-now" },
            h("div", { className: "pl-pin-label" }, "当前目标"),
            h(
              "div",
              { className: "pl-pin-value" },
              pinnedId ? (pinnedSession ? sessionLabel(pinnedSession) : shortId(pinnedId)) : "最近活动的会话",
            ),
            pinnedId
              ? h(
                  "div",
                  { className: "pl-pin-sub" },
                  snap.pinnedFound
                    ? "已钉住，她的叫醒只投这个会话。"
                    : "这个会话已经不在列表里了，叫醒会自动回退到最近活动会话；可以取消钉住或改钉一个。",
                )
              : null,
          ),
          h(
            "div",
            { className: "pl-pin-row" },
            h(
              "select",
              {
                className: "pl-select",
                "aria-label": "选择要钉住的会话",
                value: picked,
                disabled: disabled || !sessions.length,
                onChange: (e) => setPicked(e.target.value),
              },
              sessions.length
                ? sessions.map((s) => h("option", { key: s.sessionId, value: s.sessionId }, sessionLabel(s)))
                : h("option", { value: "" }, "没有可选会话"),
            ),
            h(
              "button",
              {
                type: "button",
                className: "pl-btn primary",
                disabled: disabled || !picked || (picked === pinnedId && snap.pinnedFound),
                onClick: () => run("pin.set", "pin.set", { sessionId: picked }, "已钉住会话"),
              },
              busy === "pin.set" ? "钉住中…" : picked === pinnedId && snap.pinnedFound ? "已钉住这个" : "钉到这个会话",
            ),
            h(
              "button",
              {
                type: "button",
                className: "pl-btn",
                disabled: disabled || !pinnedId,
                onClick: () => run("pin.clear", "pin.clear", {}, "已取消钉住"),
              },
              busy === "pin.clear" ? "处理中…" : "取消钉住",
            ),
          ),
          snap.sessionsError
            ? h("p", { className: "pl-note" }, "会话列表没拿到：" + snap.sessionsError)
            : !sessions.length
              ? h("p", { className: "pl-note" }, "当前没有可选的会话；在 DSH 里开一个会话后再回来刷新。")
              : null,
        ),

        h(
          "section",
          { className: "pl-card" },
          h(
            "div",
            { className: "pl-card-head" },
            h(
              "div",
              { className: "pl-card-title-wrap" },
              h("span", { className: "pl-index" }, "06"),
              h("h2", { className: "pl-h2" }, "接线信息"),
            ),
          ),
          h(
            "div",
            { className: "pl-kv" },
            h("span", { className: "pl-kv-k" }, "版本"),
            h("span", { className: "pl-kv-v" }, "dsh-pet-harness v" + (snap.version || "?")),
            h("span", { className: "pl-kv-k" }, "本机地址"),
            h("span", { className: "pl-kv-v" }, snap.origin || "（拿不到 webServer）"),
            h("span", { className: "pl-kv-k" }, "状态文件"),
            h("span", { className: "pl-kv-v" }, snap.stateFile || "（未知）"),
            h("span", { className: "pl-kv-k" }, "状态文件异常"),
            h("span", { className: "pl-kv-v" }, snap.stateError || "无"),
            h("span", { className: "pl-kv-k" }, "刷新时间"),
            h("span", { className: "pl-kv-v" }, formatTime(snap.now) + "（America/Toronto）"),
          ),
          runtimeLogs.length
            ? h(
                "div",
                { className: "pl-logs" },
                h("div", { className: "pl-logs-title" }, "运行记录"),
                runtimeLogs.map((row, i) =>
                  h(
                    "div",
                    { className: "pl-log-row", key: i },
                    h("span", { className: "pl-log-k" }, row[0]),
                    h("span", { className: "pl-log-v" }, row[1]),
                  ),
                ),
              )
            : null,
        ),
      );
    }

    function apply(ctx) {
      ctx.slots.inject("settings.section", function* () {
        yield ctx.slots.register(
          { name: "settings.section", id: "pet-harness", order: 31, label: () => "大肥鱼连线" },
          App,
        );
      });
    }

    exports.apply = apply;
    exports.inject = ["slots"];
    return module.exports;
  },
});

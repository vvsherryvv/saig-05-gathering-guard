import { session } from "../core/context.js";
import { tell, readConfig } from "../views/settings.js";
import { stop } from "../services/sequence.js";
import { refresh, display } from "../views/dashboard.js";

async function evaluate(data, cfg) {
  const response = await fetch("/api/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...cfg, frames: data.map((f) => f.points) }),
  });
  if (!response.ok) throw Error("无法计算，请检查区域和参数");
  return response.json();
}

async function recalc() {
  stop();
  if (session.busy || !session.frames.length) return;
  const v = ++session.version;
  try {
    const cfg = readConfig(),
      data = await evaluate(session.frames, cfg);
    if (v !== session.version) return;
    session.config = cfg;
    session.rows = data.rows;
    session.events = data.events;
    refresh();
    display(session.index);
  } catch (e) {
    if (v === session.version) tell(e.message + "，当前结果沿用上次有效设置");
  }
}

export { evaluate, recalc };

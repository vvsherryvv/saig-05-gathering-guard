import {
  $,
  put,
  scenes,
  defaults,
  resetBoxes,
  session,
} from "../core/context.js";
import { tell, readConfig, settings, apply } from "../views/settings.js";
import { evaluate } from "../api/evaluation.js";
import { refresh, display } from "../views/dashboard.js";
import { setTool } from "../components/region.js";

function stop() {
  clearInterval(session.timer);
  session.timer = null;
  put("play", "▶ 逐张演示");
}

async function load(files, preset = -1) {
  if (session.busy || !files.length) return;
  if (
    files.length > 180 ||
    files.some((f) => f.size > 16777216) ||
    files.reduce((s, f) => s + (f.size || 0), 0) > 268435456
  )
    return tell("最多 180 张，每张限 16 MB，整批限 256 MB");
  stop();
  setTool("");
  session.version++;
  session.busy = true;
  const old = settings(),
    next = [];
  $("wait").classList.add("visible");
  $("upload").disabled = true;
  document.querySelector("main").inert = true;
  try {
    if (preset >= 0) {
      const [, first, interval, white] = scenes[preset];
      apply({
        values: { ...defaults, interval },
        boxes: resetBoxes(),
        checks: white ? [white] : [],
      });
    } else if (session.source.includes("演练")) {
      // Never transfer a demo exemption silently to an imported scene.
      session.boxes = resetBoxes();
      session.boxes.roi = [0, 0, 1, 1];
      for (const k of ["queue", "show", "quiet"]) $(k).checked = false;
    }
    const cfg = readConfig();
    for (const item of files) {
      put(
        "wait",
        "⚡ 本机逐张识别 " + (next.length + 1) + " / " + files.length,
      );
      const file =
        typeof item === "string" ? await (await fetch(item)).blob() : item;
      const fd = new FormData();
      fd.append("file", file, "frame");
      const res = await fetch("/api/analyze", { method: "POST", body: fd }),
        d = await res.json();
      if (!res.ok) throw Error("第 " + (next.length + 1) + " 张：" + d.detail);
      const url = URL.createObjectURL(file);
      next.push({ ...d, url });
    }
    const result = await evaluate(next, cfg);
    session.frames.forEach((f) => URL.revokeObjectURL(f.url));
    session.frames = next;
    session.rows = result.rows;
    session.events = result.events;
    session.config = cfg;
    session.seriesId = crypto.randomUUID().slice(0, 8);
    session.source = preset < 0 ? "本地图片" : scenes[preset][0] + " · 演练";
    [...$("tabs").children].forEach((b, i) =>
      b.classList.toggle("active", i === preset),
    );
    refresh();
    display(session.frames.length - 1);
    if (preset < 0)
      tell("请核对时间、拍摄间隔与区域。可载入已保存的白名单方案。");
  } catch (e) {
    next.forEach((f) => URL.revokeObjectURL(f.url));
    apply(old);
    tell(e.message);
  } finally {
    session.busy = false;
    $("wait").classList.remove("visible");
    $("upload").disabled = false;
    document.querySelector("main").inert = false;
  }
}

export { stop, load };

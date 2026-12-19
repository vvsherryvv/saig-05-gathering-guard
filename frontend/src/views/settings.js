import { $, put, seconds, defaults, session } from "../core/context.js";

function tell(text) {
  put("toast", text);
  $("toast").hidden = false;
  clearTimeout(session.toastTimer);
  session.toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
}

function readConfig() {
  for (const el of document.querySelectorAll(
    'input[type="number"],input[type="time"]',
  )) {
    if (!el.checkValidity())
      throw Error("请检查拍摄时间、间隔和阈值是否在有效范围内");
  }
  if ($("quiet").checked && seconds("from") === seconds("to"))
    throw Error("活动起止时间不能相同");
  const cfg = {
    start: seconds("start"),
    roi: session.boxes.roi,
    quiet: $("quiet").checked ? [seconds("from"), seconds("to")] : null,
  };
  for (const k of ["queue", "show"])
    cfg[k] = $(k).checked ? session.boxes[k] : null;
  for (const k of [
    "interval",
    "window",
    "rise",
    "minimum",
    "radius",
    "dwell",
    "cooldown",
  ])
    cfg[k] = Number($(k).value);
  cfg.radius /= 100;
  return cfg;
}

function settings() {
  return {
    boxes: session.boxes,
    values: Object.fromEntries(
      Object.keys(defaults).map((k) => [k, $(k).value]),
    ),
    checks: ["queue", "show", "quiet"].filter((k) => $(k).checked),
  };
}

function apply(s) {
  session.boxes = s.boxes;
  for (const [k, v] of Object.entries(s.values)) $(k).value = v;
  for (const k of ["queue", "show", "quiet"])
    $(k).checked = s.checks.includes(k);
}

export { tell, readConfig, settings, apply };

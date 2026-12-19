import { $, put, logs } from "../core/context.js";

function refreshLog() {
  put("logCount", logs.length + " 条 ▾");
  $("log").replaceChildren();
  logs.forEach((r) => {
    const el = document.createElement("div");
    el.className = "review-item";
    el.textContent =
      r.decided +
      " · " +
      r.source +
      " #" +
      r.batch +
      " · 第 " +
      (r.i + 1) +
      " 张 · " +
      r.total +
      " 人 · " +
      r.decision;
    $("log").append(el);
  });
}

export { refreshLog };

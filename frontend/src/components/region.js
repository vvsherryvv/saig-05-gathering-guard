import { put, names, session, pic } from "../core/context.js";

function setTool(k) {
  session.tool = k;
  session.drag = null;
  pic.classList.toggle("drawing", !!session.tool);
  document
    .querySelectorAll("[data-box]")
    .forEach((el) => el.classList.toggle("active", el.dataset.box === k));
  put(
    "toolTip",
    session.tool
      ? "拖动框选" + names[k] + "，按 Esc 取消"
      : "选上方工具后，按住鼠标拖出矩形区域",
  );
}

function position(e) {
  const b = pic.getBoundingClientRect();
  return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height].map(
    (v) => Math.max(0, Math.min(1, v)),
  );
}

export { setTool, position };

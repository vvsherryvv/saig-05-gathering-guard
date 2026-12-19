import {
  $,
  put,
  pad,
  scenes,
  defaults,
  session,
  logs,
  pic,
  plot,
  rectangle,
} from "./core/context.js";
import { clock } from "./services/time.js";
import { tell, readConfig, settings, apply } from "./views/settings.js";
import { recalc } from "./api/evaluation.js";
import { stop, load } from "./services/sequence.js";
import { jump, decision, display } from "./views/dashboard.js";
import { draw } from "./components/plot.js";
import { setTool, position } from "./components/region.js";
import { refreshLog } from "./views/reviews.js";
import { upload } from "./services/upload.js";

plot.onclick = (e) => {
  const fraction =
    (((e.clientX - plot.getBoundingClientRect().left) / plot.clientWidth) *
      1000 -
      80) /
    840;
  jump(
    Math.round(Math.min(1, Math.max(0, fraction)) * (session.rows.length - 1)),
  );
};

document.querySelectorAll("[data-box]").forEach(
  (b) =>
    (b.onclick = () => {
      stop();
      setTool(b.dataset.box === session.tool ? "" : b.dataset.box);
      draw();
    }),
);

pic.onpointerdown = (e) => {
  if (!session.tool || !session.frames.length) return;
  pic.setPointerCapture(e.pointerId);
  session.drag = { a: position(e), b: position(e) };
};

pic.onpointermove = (e) => {
  if (session.drag) {
    session.drag.b = position(e);
    draw();
  }
};

pic.onpointerup = (e) => {
  if (!session.drag) return;
  const b = rectangle(session.drag.a, position(e));
  session.drag = null;
  if (b[2] - b[0] < 0.025 || b[3] - b[1] < 0.025) {
    tell("选区太小，请重新拖动");
    draw();
    return;
  }
  session.boxes[session.tool] = b;
  if (session.tool !== "roi") $(session.tool).checked = true;
  setTool("");
  recalc();
};

pic.onpointercancel = () => {
  setTool("");
  draw();
};

document.onkeydown = (e) => {
  if (e.key === "Escape") {
    setTool("");
    draw();
  }
};

$("clear").onclick = () => {
  setTool("");
  session.boxes.roi = [0, 0, 1, 1];
  $("queue").checked = $("show").checked = false;
  recalc();
};

$("save").onclick = () => {
  try {
    readConfig();
    localStorage.setItem("gather05config", JSON.stringify(settings()));
    tell("区域、时间和阈值已保存在本机");
  } catch (e) {
    tell(e.message);
  }
};

$("restore").onclick = () => {
  const s = localStorage.getItem("gather05config");
  if (!s) return tell("请先保存方案");
  apply(JSON.parse(s));
  setTool("");
  recalc();
  tell("已载入本机保存的方案");
};

$("defaults").onclick = () => {
  for (const k of ["window", "rise", "minimum", "dwell", "radius", "cooldown"])
    $(k).value = defaults[k];
  recalc();
};

$("dots").onchange = draw;

document
  .querySelectorAll("main input:not(#dots)")
  .forEach((el) => (el.onchange = recalc));

$("play").onclick = () => {
  if (session.timer) return stop();
  if (!session.rows.length) return;
  display(0);
  put("play", "Ⅱ 暂停");
  session.timer = setInterval(() => {
    display(session.index + 1);
    if (session.index >= session.rows.length - 1) stop();
  }, 1100);
};

document.querySelectorAll("[data-decision]").forEach(
  (b) =>
    (b.onclick = () => {
      if (!session.frames.length) return;
      stop();
      logs.unshift({
        batch: session.seriesId,
        i: session.index,
        rule: JSON.stringify(session.config),
        source: session.source,
        decided: new Date().toLocaleString("zh-CN"),
        decision: b.dataset.decision,
        total: session.rows[session.index].total,
      });
      logs.splice(200);
      localStorage.setItem("gather05reviews", JSON.stringify(logs));
      refreshLog();
      display(session.index);
      tell("已记录第 " + (session.index + 1) + " 张的人工复核结果");
    }),
);

$("export").onclick = () => {
  stop();
  if (
    !session.frames.length ||
    session.pending ||
    !session.frames[session.index].img?.naturalWidth
  )
    return tell("请等待图片加载完成");
  const r = session.rows[session.index],
    out = document.createElement("canvas"),
    c = out.getContext("2d");
  out.width = 1200;
  out.height = 1320;
  c.fillStyle = "#0b1322";
  c.fillRect(0, 0, 1200, 1320);
  function line(t, y, size = 24, color = "#e5efff") {
    c.font = "bold " + size + "px sans-serif";
    c.fillStyle = color;
    c.fillText(t, 45, y, 1110);
  }
  line("#05   " + $("headline").textContent, 54, 35, "#7dd3fc");
  line(
    session.source +
      "   ·   " +
      session.seriesId +
      "   ·   第 " +
      (session.index + 1) +
      " 张   ·   " +
      clock(r.time) +
      "   ·   间隔 " +
      session.config.interval +
      " 秒",
    101,
  );
  const scale = Math.min(1110 / pic.width, 650 / pic.height);
  c.drawImage(
    pic,
    (1200 - pic.width * scale) / 2,
    126,
    pic.width * scale,
    pic.height * scale,
  );
  line($("hint").textContent, 821);
  line(
    "人数曲线    黄色：总人数 " +
      r.total +
      "    蓝色：参与判断 " +
      (r.quiet ? 0 : r.count) +
      "    红点：提示触发",
    870,
    23,
  );
  c.drawImage(plot, 45, 890, 1110, 302);
  line(
    "人工复核：" +
      (decision()?.decision || "待复核") +
      "    ·    仅作辅助提示，不自动定性或处置",
    1250,
    24,
    "#fde68a",
  );
  line(
    "时间按输入的首张时间和间隔推算。围聚仅表示同一位置持续有人群，不跟踪个人。",
    1290,
    21,
    "#9eb3d6",
  );
  const a = document.createElement("a");
  a.download =
    "聚集复核-" + session.seriesId + "-" + (session.index + 1) + ".png";
  a.href = out.toDataURL();
  a.click();
};

$("upload").onclick = () => $("files").click();

$("files").onchange = (e) => {
  upload(e.target.files);
  e.target.value = "";
};

document.ondragover = (e) => e.preventDefault();

document.ondrop = (e) => {
  e.preventDefault();
  upload(e.dataTransfer.files);
};

scenes.forEach(([title, first, dt, exempt, folder = "plaza"], i) => {
  const b = document.createElement("button");
  b.className = "btn sm";
  b.textContent = title;
  b.onclick = () =>
    load(
      Array.from(
        { length: 4 },
        (_, j) => "/sample_data/" + folder + "/" + pad(first + j) + ".png",
      ),
      i,
    );
  $("tabs").append(b);
});

refreshLog();

fetch("/api/status")
  .then((r) => r.json())
  .then((s) => {
    put("device", s.device.toUpperCase());
    $("tabs").firstChild.click();
  })
  .catch(() => tell("请检查本机服务"));

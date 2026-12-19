import { $, names, session, pic, inside, rectangle } from "../core/context.js";
import { clock } from "../services/time.js";

function draw() {
  const f = session.frames[session.index];
  if (!f) return;
  if (!f.img) {
    const img = new Image();
    img.onload = () => {
      if (f === session.frames[session.index]) draw();
    };
    img.src = f.url;
    f.img = img;
    // Limit decoded bitmap retention when testing long sequences.
    session.frames.forEach((v, j) => {
      if (Math.abs(j - session.index) > 2) delete v.img;
    });
  }
  if (!f.img.naturalWidth) {
    pic.getContext("2d").clearRect(0, 0, pic.width, pic.height);
    session.pending = 1;
    return;
  }
  session.pending = 0;
  const scaleToFit = Math.min(
    1200 / f.img.naturalWidth,
    1600 / f.img.naturalHeight,
  );
  const w = (pic.width = Math.max(
      1,
      Math.round(scaleToFit * f.img.naturalWidth),
    )),
    h = (pic.height = Math.max(
      1,
      Math.round(scaleToFit * f.img.naturalHeight),
    ));
  const c = pic.getContext("2d"),
    r = session.rows[session.index];
  c.drawImage(f.img, 0, 0, w, h);
  function box(key, b) {
    const col = { roi: "#38bdf8", queue: "#34d399", show: "#c4b5fd" }[key];
    const x = b[0] * w,
      y = b[1] * h;
    c.fillStyle = col + (key === "roi" ? "0a" : "38");
    c.strokeStyle = col;
    c.lineWidth = 4;
    c.fillRect(x, y, (b[2] - b[0]) * w, (b[3] - b[1]) * h);
    c.strokeRect(x, y, (b[2] - b[0]) * w, (b[3] - b[1]) * h);
    c.fillStyle = "#081421ed";
    c.fillRect(x, y, 116, 39);
    c.font = "bold 23px sans-serif";
    c.fillStyle = col;
    c.fillText(names[key], x + 10, y + 28);
  }
  for (const k of Object.keys(session.boxes))
    if (session.config[k]) box(k, session.config[k]);
  if (r.center && r.peak >= session.config.minimum && !r.quiet) {
    c.beginPath();
    c.ellipse(
      r.center[0] * w,
      r.center[1] * h,
      session.config.radius * w,
      session.config.radius * h,
      0,
      0,
      Math.PI * 2,
    );
    c.setLineDash([14, 9]);
    c.lineWidth = 4;
    c.strokeStyle = r.active.length ? "#ff6464" : "#fbbf24";
    c.stroke();
    c.setLineDash([]);
  }
  if ($("dots").checked)
    for (const p of f.points) {
      if (!inside(session.config.roi, p)) continue;
      c.beginPath();
      c.arc(p[0] * w, p[1] * h, 10, 0, Math.PI * 2);
      c.fillStyle =
        r.quiet ||
        inside(session.config.queue, p) ||
        inside(session.config.show, p)
          ? "#34d399"
          : "#38bdf8";
      c.fill();
      c.strokeStyle = "#071628";
      c.lineWidth = 4;
      c.stroke();
      c.strokeStyle = "white";
      c.lineWidth = 1.6;
      c.stroke();
    }
  if (session.drag)
    box(session.tool, rectangle(session.drag.a, session.drag.b));
}

function graph(canvas, idx) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const top = Math.max(
    4,
    Math.ceil(Math.max(...session.rows.map((r) => r.total)) / 4) * 4,
  );
  const x = (i) =>
    session.rows.length === 1
      ? w / 2
      : 80 + ((w - 160) * i) / (session.rows.length - 1);
  const y = (n) => h - 57 - ((h - 89) * n) / top;
  c.fillStyle = "#0a1324";
  c.fillRect(0, 0, w, h);
  c.lineWidth = 1.5;
  c.font = "21px sans-serif";
  c.textAlign = "right";
  for (let n = 0; n <= 4; n++) {
    const a = (n * top) / 4;
    c.strokeStyle = "#263c59";
    c.beginPath();
    c.moveTo(65, y(a));
    c.lineTo(w - 48, y(a));
    c.stroke();
    c.fillStyle = "#a9c2de";
    c.fillText(a, 52, y(a) + 6);
  }
  c.textAlign = "center";
  session.rows.forEach((r, i) => {
    if (
      i === session.rows.length - 1 ||
      (!(i % Math.ceil(session.rows.length / 5)) &&
        session.rows.length - 1 - i >= Math.ceil(session.rows.length / 8))
    ) {
      c.fillStyle = "#aac1df";
      c.fillText(clock(r.time).slice(-8), x(i), h - 16);
    }
    if (r.quiet) {
      const dx = (w - 160) / Math.max(1, session.rows.length - 1);
      c.fillStyle = "#10b98126";
      c.fillRect(x(i) - dx / 2, 25, dx, h - 75);
    }
  });
  for (const [key, col, width] of [
    ["total", "#fbbf24", 9],
    ["count", "#38bdf8", 5],
  ]) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.beginPath();
    session.rows.forEach((r, i) =>
      c.lineTo(x(i), y(key === "count" && r.quiet ? 0 : r[key])),
    );
    c.stroke();
    session.rows.forEach((r, i) => {
      if (session.rows.length > 24 && !r.fired.length && i !== idx) return;
      const py = y(key === "count" && r.quiet ? 0 : r[key]);
      c.beginPath();
      c.arc(x(i), py, (i === idx ? 10 : 6) + (width === 9 ? 3 : 0), 0, 7);
      c.fillStyle = key === "count" && r.fired.length ? "#fb7185" : col;
      c.fill();
    });
  }
  c.fillStyle = "#fff";
  c.font = "bold 23px sans-serif";
  c.fillText(
    session.rows[idx].total + "人",
    x(idx),
    y(session.rows[idx].total) - 17,
  );
}

export { draw, graph };

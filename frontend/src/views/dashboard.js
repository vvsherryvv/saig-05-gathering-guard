import { $, put, pretty, names, session, logs, plot } from "../core/context.js";
import { clock } from "../services/time.js";
import { stop } from "../services/sequence.js";
import { draw, graph } from "../components/plot.js";

function refresh() {
  $("strip").replaceChildren();
  $("events").replaceChildren();
  session.rows.forEach((r, i) => {
    const tile = document.createElement("button");
    tile.className = "tile" + (r.active.length ? " hot" : "");
    const img = new Image();
    img.src = session.frames[i].url;
    img.loading = "lazy";
    img.alt = "第 " + (i + 1) + " 张";
    tile.append(img, clock(r.time) + " · " + r.total + "人");
    tile.onclick = () => jump(i);
    $("strip").append(tile);
  });
  put("nEvents", session.events.length + " 条");
  for (const e of session.events) {
    const r = session.rows[e.index],
      b = document.createElement("button"),
      img = new Image(),
      div = document.createElement("div");
    b.className = "event";
    img.src = session.frames[e.index].url;
    const title = document.createElement("b"),
      sub = document.createElement("small");
    title.textContent = names[e.kind] + " · " + clock(r.time);
    sub.textContent =
      e.kind === "rise"
        ? pretty(r.span) + "内增加 " + r.delta + " 人，当前 " + r.count + " 人"
        : "同一位置约 " + r.peak + " 人，持续 " + pretty(r.duration);
    div.append(title, sub);
    b.append(img, div);
    b.onclick = () => jump(e.index);
    $("events").append(b);
  }
  if (!session.events.length) {
    const msg = document.createElement("div");
    msg.className = "noevent";
    msg.textContent =
      session.rows.length === 1
        ? "单张只能统计人数，请补充连续图片"
        : "本组暂无提示";
    $("events").append(msg);
  }
  $("play").disabled = session.rows.length < 2;
  const enabled = [
    session.config.queue,
    session.config.show,
    session.config.quiet,
  ].filter(Boolean).length;
  put("summary", enabled ? "已启用 " + enabled + " 项" : "未启用");
}

function jump(i) {
  stop();
  display(i);
}

function decision() {
  return logs.find(
    (r) =>
      r.batch === session.seriesId &&
      r.i === session.index &&
      r.rule === JSON.stringify(session.config),
  );
}

function display(i) {
  if (!session.rows[i]) return;
  session.index = i;
  const r = session.rows[i],
    f = session.frames[i],
    one = session.rows.length === 1;
  const activity = r.active.map((k) => names[k]).join("、");
  let title = "当前未发现突增或持续围聚",
    hint = "观察区内 " + r.total + " 人，其中 " + r.count + " 人参与判断",
    level = "normal";
  if (r.quiet) {
    title = "活动时段内 · 暂停提示";
    hint = "仍统计人数，不累计围聚时间，活动结束后重新观察";
  } else if (one) {
    title = "单张图片 · 暂不判断异常";
    hint = "需同一场景的连续图片，确认时间和拍摄间隔后再判断";
    level = "observing";
  } else if (activity) {
    title = activity + " · 请人工复核";
    level = "alert";
    hint = r.active.includes("rise")
      ? pretty(r.span) +
        "内从 " +
        (r.count - r.delta) +
        " 人增加到 " +
        r.count +
        " 人，净增 " +
        r.delta +
        " 人"
      : "同一位置聚集约 " + r.peak + " 人，已持续 " + pretty(r.duration);
    if (!r.fired.length) hint += " · 本帧不重复提醒";
  } else if (r.ignored && !r.count) {
    title = "白名单区域内 · 不提示";
    hint = "观察区共 " + r.total + " 人，区域外仍正常判断";
  } else if (!i) {
    title = "已记录首张人数 · 等待下一张";
  } else if (
    r.peak >= session.config.minimum &&
    session.config.interval <= 120
  ) {
    title = "人群较集中 · 持续观察";
    level = "observing";
    hint = "同处围聚 " + pretty(r.duration) + "，还需核对时长与连续帧数";
  } else if (
    session.config.interval > 120 ||
    session.config.interval > session.config.window
  ) {
    title = "拍摄间隔较长 · 部分规则无法判断";
    level = "observing";
    hint = "突增需要间隔不超过窗口，围聚需要间隔不超过 120 秒";
  }
  put("headline", title);
  put("hint", hint);
  $("banner").className = "alert-banner level-" + level;
  put("total", r.total + " 人");
  put(
    "included",
    "参与判断 " +
      (r.quiet ? 0 : r.count) +
      " 人 · 豁免 " +
      (r.quiet ? r.total : r.ignored) +
      " 人",
  );
  put(
    "delta",
    r.delta == null ? "—" : (r.delta > 0 ? "+" : "") + r.delta + " 人",
  );
  put(
    "base",
    session.config.window + " 秒内增加 " + session.config.rise + " 人提示",
  );
  put("peak", r.quiet ? "—" : r.peak + " 人");
  put("need", "聚集 " + session.config.minimum + " 人起计时");
  put("duration", pretty(r.duration));
  put("target", "满 " + pretty(session.config.dwell) + " 且至少 3 张");
  $("delta").style.color = r.active.includes("rise") ? "#fb7185" : "#7dd3fc";
  put("meta", session.source + " · " + clock(r.time));
  put(
    "range",
    "共 " + pretty((session.rows.length - 1) * session.config.interval),
  );
  put("index", session.index + 1 + " / " + session.rows.length);
  put("timing", "本机分析 · " + f.ms + " ms");
  put(
    "reviewHint",
    "第 " +
      (session.index + 1) +
      " 张 · " +
      (decision()?.decision || "仅作提示，请人工复核，系统不自动处置。"),
  );
  [...$("strip").children].forEach((b, j) =>
    b.classList.toggle("active", i === j),
  );
  const tile = $("strip").children[i];
  $("strip").scrollLeft =
    tile.offsetLeft - ($("strip").clientWidth - tile.clientWidth) / 2;
  [...$("events").children].forEach((b, j) =>
    b.classList.toggle("selected", session.events[j]?.index === i),
  );
  graph(plot, i);
  draw();
}

export { refresh, jump, decision, display };

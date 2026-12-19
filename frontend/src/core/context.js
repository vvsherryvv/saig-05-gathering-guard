const $ = (id) => document.getElementById(id),
  put = (id, v) => ($(id).textContent = v);

const pad = (n) => String(n).padStart(2, "0");

const seconds = (id) =>
  $(id)
    .value.split(":")
    .reduce((t, n, i) => t + Number(n) * [3600, 60, 1][i], 0);

const pretty = (t) =>
  t >= 60
    ? Math.floor(t / 60) + "分" + (t % 60 ? (t % 60) + "秒" : "")
    : t + "秒";

const names = {
  rise: "人数突增",
  stay: "持续围聚",
  roi: "观察区",
  queue: "排队区",
  show: "表演区",
};

const scenes = [
  ["人数突增", 1, 10],
  ["持续围聚", 5, 60],
  ["排队区白名单", 9, 60, "queue"],
  ["表演区白名单", 5, 60, "show"],
  ["活动时段", 1, 10, "quiet"],
  ["正常通行", 13, 60],
  ["🌧 雨中突增", 1, 10, null, "winter"],
  ["❄ 雪中围聚", 5, 60, null, "winter"],
];

const defaults = {
  interval: 10,
  window: 60,
  rise: 10,
  minimum: 8,
  dwell: 180,
  radius: 34,
  cooldown: 300,
  start: "14:00:00",
  from: "13:30",
  to: "15:00",
};

const resetBoxes = () => ({
  roi: [0, 0, 1, 1],
  queue: [0.04, 0.29, 0.88, 0.8],
  show: [0.2, 0.31, 0.84, 0.84],
});

const logs = JSON.parse(localStorage.getItem("gather05reviews") || "[]");

const pic = $("picture"),
  plot = $("plot");

const inside = (b, p) =>
  b && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];

const rectangle = (a, b) => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[0], b[0]),
  Math.max(a[1], b[1]),
];

const session = {
  boxes: resetBoxes(),
  frames: [],
  rows: [],
  events: [],
  index: 0,
  seriesId: "",
  source: "",
  config: null,
  tool: "",
  drag: null,
  timer: undefined,
  toastTimer: undefined,
  version: 0,
  busy: false,
  pending: 0,
};

export {
  $,
  put,
  pad,
  seconds,
  pretty,
  names,
  scenes,
  defaults,
  resetBoxes,
  session,
  logs,
  pic,
  plot,
  inside,
  rectangle,
};

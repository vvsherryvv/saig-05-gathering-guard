import { pad } from "../core/context.js";

function clock(t) {
  const d = Math.floor(t / 86400);
  return (
    (d ? "+" + d + "日 " : "") +
    [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60]
      .map(pad)
      .join(":")
  );
}

export { clock };

export type LogLevel = "silent" | "error" | "warn" | "info" | "debug";

const order: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

function now() {
  return new Date().toISOString();
}

export function createLogger(level: LogLevel) {
  const min = order[level] ?? order.info;
  const enabled = (l: LogLevel) => order[l] <= min && l !== "silent";

  const log = (l: LogLevel, msg: string, extra?: Record<string, unknown>) => {
    if (!enabled(l)) return;
    const base = `[${now()}] [${l.toUpperCase()}] ${msg}`;
    if (extra && Object.keys(extra).length) {
      // eslint-disable-next-line no-console
      console.log(base, JSON.stringify(extra));
    } else {
      // eslint-disable-next-line no-console
      console.log(base);
    }
  };

  return {
    error: (msg: string, extra?: Record<string, unknown>) => log("error", msg, extra),
    warn: (msg: string, extra?: Record<string, unknown>) => log("warn", msg, extra),
    info: (msg: string, extra?: Record<string, unknown>) => log("info", msg, extra),
    debug: (msg: string, extra?: Record<string, unknown>) => log("debug", msg, extra),
  };
}
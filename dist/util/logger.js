"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLogger = createLogger;
const order = {
    silent: 0,
    error: 1,
    warn: 2,
    info: 3,
    debug: 4,
};
function now() {
    return new Date().toISOString();
}
function createLogger(level) {
    const min = order[level] ?? order.info;
    const enabled = (l) => order[l] <= min && l !== "silent";
    const log = (l, msg, extra) => {
        if (!enabled(l))
            return;
        const base = `[${now()}] [${l.toUpperCase()}] ${msg}`;
        if (extra && Object.keys(extra).length) {
            // eslint-disable-next-line no-console
            console.log(base, JSON.stringify(extra));
        }
        else {
            // eslint-disable-next-line no-console
            console.log(base);
        }
    };
    return {
        error: (msg, extra) => log("error", msg, extra),
        warn: (msg, extra) => log("warn", msg, extra),
        info: (msg, extra) => log("info", msg, extra),
        debug: (msg, extra) => log("debug", msg, extra),
    };
}

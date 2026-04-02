"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InMemoryQueue = void 0;
class InMemoryQueue {
    name;
    handlers = [];
    queue = [];
    processing = false;
    constructor(name) {
        this.name = name;
    }
    subscribe(handler) {
        this.handlers.push(handler);
        void this.drain();
    }
    async publish(payload) {
        const msg = {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            payload,
        };
        this.queue.push(msg);
        await this.drain();
    }
    async drain() {
        if (this.processing)
            return;
        this.processing = true;
        try {
            while (this.queue.length > 0) {
                const msg = this.queue.shift();
                if (!msg)
                    break;
                const promises = this.handlers.map((h) => Promise.resolve(h(msg)));
                await Promise.allSettled(promises);
            }
        }
        finally {
            this.processing = false;
        }
    }
}
exports.InMemoryQueue = InMemoryQueue;

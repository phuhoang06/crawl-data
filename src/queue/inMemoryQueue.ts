export type QueueMessage<T> = {
  id: string;
  payload: T;
};

export type QueueHandler<T> = (msg: QueueMessage<T>) => Promise<void> | void;

export class InMemoryQueue<T> {
  name: string;
  private handlers: Array<QueueHandler<T>> = [];
  private queue: Array<QueueMessage<T>> = [];
  private processing = false;

  constructor(name: string) {
    this.name = name;
  }

  subscribe(handler: QueueHandler<T>) {
    this.handlers.push(handler);
    void this.drain();
  }

  async publish(payload: T) {
    const msg: QueueMessage<T> = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      payload,
    };
    this.queue.push(msg);
    await this.drain();
  }

  private async drain() {
    if (this.processing) return;
    this.processing = true;
    try {
      while (this.queue.length > 0) {
        const msg = this.queue.shift();
        if (!msg) break;
        const promises = this.handlers.map((h) => Promise.resolve(h(msg)));
        await Promise.allSettled(promises);
      }
    } finally {
      this.processing = false;
    }
  }
}


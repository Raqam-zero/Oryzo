type SignalListener<T extends unknown[] = unknown[]> = (...args: T) => void;

interface ListenerEntry<T extends unknown[]> {
  fn: SignalListener<T>;
  once: boolean;
}

export class MinSignal<T extends unknown[] = []> {
  private _listeners: ListenerEntry<T>[] = [];

  add(fn: SignalListener<T>) {
    this._listeners.push({ fn, once: false });
  }

  addOnce(fn: SignalListener<T>) {
    this._listeners.push({ fn, once: true });
  }

  remove(fn: SignalListener<T>) {
    this._listeners = this._listeners.filter((entry) => entry.fn !== fn);
  }

  removeAll() {
    this._listeners.length = 0;
  }

  dispatch(...args: T) {
    const entries = this._listeners.slice();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.once) {
        const idx = this._listeners.indexOf(entry);
        if (idx !== -1) this._listeners.splice(idx, 1);
      }
      entry.fn(...args);
    }
  }
}

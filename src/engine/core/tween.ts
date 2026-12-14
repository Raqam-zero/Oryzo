import { EaseFn, math } from "./math";

const tweenInstances: Tween<Record<string, number>>[] = [];

export class Tween<T extends object = Record<string, number>> {
  target: T;
  fromProperties: Record<string, number> = {};
  toProperties: Record<string, number> = {};
  onComplete?: () => void;
  onUpdate?: () => void;
  t = 0;
  duration = 0;
  easeFn: EaseFn | null = null;
  autoUpdate = true;
  isActive = false;

  constructor(target: T, onComplete?: () => void, onUpdate?: () => void) {
    this.target = target;
    this.onComplete = onComplete;
    this.onUpdate = onUpdate;
    tweenInstances.push(this as unknown as Tween<Record<string, number>>);
  }

  static autoUpdate(dt: number) {
    for (let i = 0; i < tweenInstances.length; i++) {
      const inst = tweenInstances[i];
      if (inst.autoUpdate) inst.update(dt);
    }
  }

  dispose() {
    const idx = tweenInstances.indexOf(this as unknown as Tween<Record<string, number>>);
    if (idx !== -1) tweenInstances.splice(idx, 1);
  }

  restart() {
    this.isActive = true;
    this.t = 0;
  }

  kill() {
    this.t = this.duration;
  }

  to(duration: number, props: Record<string, number>, easeFn: EaseFn | null = null) {
    const from: Record<string, number> = {};
    const record = this.target as unknown as Record<string, number>;
    for (const key in props) {
      from[key] = record[key];
    }
    this.fromTo(duration, from, props, easeFn);
  }

  fromTo(
    duration: number,
    from: Record<string, number>,
    to: Record<string, number>,
    easeFn: EaseFn | null = null
  ) {
    this.duration = duration;
    this.easeFn = easeFn;
    this.fromProperties = from;
    this.toProperties = to;
    this.restart();
    this.update(0, this.duration === 0);
  }

  update(dt = 0, force = false) {
    if (this.t < this.duration || force) {
      this.t = this.duration === 0 ? 0 : Math.min(this.duration, this.t + dt);
      let progress = this.duration === 0 ? 1 : this.t / this.duration;
      if (this.easeFn) progress = this.easeFn(progress);
      const record = this.target as unknown as Record<string, number>;
      for (const key in this.toProperties) {
        record[key] = math.mix(this.fromProperties[key], this.toProperties[key], progress);
      }
      this.onUpdate?.();
      if (this.t === this.duration) {
        this.isActive = false;
        this.onComplete?.();
      }
    }
  }
}

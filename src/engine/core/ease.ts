class Ease {
  linear(t: number) {
    return t;
  }

  quadIn(t: number) {
    return t * t;
  }

  quadOut(t: number) {
    return t * (2 - t);
  }

  quadInOut(t: number) {
    return (t *= 2) < 1 ? 0.5 * t * t : -0.5 * (--t * (t - 2) - 1);
  }

  cubicIn(t: number) {
    return t * t * t;
  }

  cubicOut(t: number) {
    return --t * t * t + 1;
  }

  cubicInOut(t: number) {
    return (t *= 2) < 1 ? 0.5 * t * t * t : 0.5 * ((t -= 2) * t * t + 2);
  }

  quartIn(t: number) {
    return t * t * t * t;
  }

  quartOut(t: number) {
    return 1 - --t * t * t * t;
  }

  quartInOut(t: number) {
    return (t *= 2) < 1 ? 0.5 * t * t * t * t : -0.5 * ((t -= 2) * t * t * t - 2);
  }

  quintIn(t: number) {
    return t * t * t * t * t;
  }

  quintOut(t: number) {
    return --t * t * t * t * t + 1;
  }

  quintInOut(t: number) {
    return (t *= 2) < 1 ? 0.5 * t * t * t * t * t : 0.5 * ((t -= 2) * t * t * t * t + 2);
  }

  sineIn(t: number) {
    return 1 - Math.cos((t * Math.PI) / 2);
  }

  sineOut(t: number) {
    return Math.sin((t * Math.PI) / 2);
  }

  sineInOut(t: number) {
    return 0.5 * (1 - Math.cos(Math.PI * t));
  }

  expoIn(t: number) {
    return t === 0 ? 0 : Math.pow(1024, t - 1);
  }

  expoOut(t: number) {
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  expoInOut(t: number) {
    if (t === 0) return 0;
    if (t === 1) return 1;
    return (t *= 2) < 1 ? 0.5 * Math.pow(1024, t - 1) : 0.5 * (-Math.pow(2, -10 * (t - 1)) + 2);
  }

  circIn(t: number) {
    return 1 - Math.sqrt(1 - t * t);
  }

  circOut(t: number) {
    return Math.sqrt(1 - --t * t);
  }

  circInOut(t: number) {
    return (t *= 2) < 1
      ? -0.5 * (Math.sqrt(1 - t * t) - 1)
      : 0.5 * (Math.sqrt(1 - (t -= 2) * t) + 1);
  }

  elasticIn(t: number) {
    if (t === 0) return 0;
    if (t === 1) return 1;
    const p = 0.4;
    const s = p / 4;
    return -(Math.pow(2, 10 * (t -= 1)) * Math.sin(((t - s) * 2 * Math.PI) / p));
  }

  elasticOut(t: number) {
    if (t === 0) return 0;
    if (t === 1) return 1;
    const p = 0.4;
    const s = p / 4;
    return Math.pow(2, -10 * t) * Math.sin(((t - s) * 2 * Math.PI) / p) + 1;
  }

  elasticInOut(t: number) {
    if (t === 0) return 0;
    if (t === 1) return 1;
    const p = 0.4;
    const s = p / 4;
    return (t *= 2) < 1
      ? -0.5 * Math.pow(2, 10 * (t -= 1)) * Math.sin(((t - s) * 2 * Math.PI) / p)
      : Math.pow(2, -10 * (t -= 1)) * Math.sin(((t - s) * 2 * Math.PI) / p) * 0.5 + 1;
  }

  backIn(t: number) {
    const s = 1.70158;
    return t * t * ((s + 1) * t - s);
  }

  backOut(t: number) {
    const s = 1.70158;
    return --t * t * ((s + 1) * t + s) + 1;
  }

  backInOut(t: number) {
    const s = 2.5949095;
    return (t *= 2) < 1 ? 0.5 * t * t * ((s + 1) * t - s) : 0.5 * ((t -= 2) * t * ((s + 1) * t + s) + 2);
  }

  bounceIn(t: number) {
    return 1 - this.bounceOut(1 - t);
  }

  bounceOut(t: number) {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75;
    if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375;
    return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375;
  }

  bounceInOut(t: number) {
    return t < 0.5 ? this.bounceIn(t * 2) * 0.5 : this.bounceOut(t * 2 - 1) * 0.5 + 0.5;
  }

  cubicBezier(t: number, p1x: number, p1y: number, p2x: number, p2y: number) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (p1x === p1y && p2x === p2y) return t;
    const ax = 1 - 3 * p2x + 3 * p1x;
    const bx = 3 * p2x - 6 * p1x;
    const cx = 3 * p1x;
    const ay = 1 - 3 * p2y + 3 * p1y;
    const by = 3 * p2y - 6 * p1y;
    const cy = 3 * p1y;
    let x = t;
    for (let i = 0; i < 100; i++) {
      const err = ((ax * x + bx) * x + cx) * x - t;
      const dx = 3 * ax * x * x + 2 * bx * x + cx;
      x = Math.min(Math.max(x - err / (dx === 0 ? 1e-6 : dx), 0), 1);
    }
    return ((ay * x + by) * x + cy) * x;
  }
}

export const ease = new Ease();

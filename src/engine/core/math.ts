export type EaseFn = (t: number) => number;

export const ease = {
  quadIn(e: number): number {
    return e * e;
  },
  quadOut(e: number): number {
    return e * (2 - e);
  },
  quadInOut(e: number): number {
    return (e *= 2) < 1 ? 0.5 * e * e : -0.5 * (--e * (e - 2) - 1);
  },
  cubicIn(e: number): number {
    return e * e * e;
  },
  cubicOut(e: number): number {
    return --e * e * e + 1;
  },
  cubicInOut(e: number): number {
    return (e *= 2) < 1 ? 0.5 * e * e * e : 0.5 * ((e -= 2) * e * e + 2);
  },
  quartIn(e: number): number {
    return e * e * e * e;
  },
  quartOut(e: number): number {
    return 1 - --e * e * e * e;
  },
  quartInOut(e: number): number {
    return (e *= 2) < 1 ? 0.5 * e * e * e * e : -0.5 * ((e -= 2) * e * e * e - 2);
  },
  quintIn(e: number): number {
    return e * e * e * e * e;
  },
  quintOut(e: number): number {
    return --e * e * e * e * e + 1;
  },
  quintInOut(e: number): number {
    return (e *= 2) < 1 ? 0.5 * e * e * e * e * e : 0.5 * ((e -= 2) * e * e * e * e + 2);
  },
  sineIn(e: number): number {
    return 1 - Math.cos((e * Math.PI) / 2);
  },
  sineOut(e: number): number {
    return Math.sin((e * Math.PI) / 2);
  },
  sineInOut(e: number): number {
    return 0.5 * (1 - Math.cos(Math.PI * e));
  },
  expoIn(e: number): number {
    return e === 0 ? 0 : Math.pow(1024, e - 1);
  },
  expoOut(e: number): number {
    return e === 1 ? 1 : 1 - Math.pow(2, -10 * e);
  },
  expoInOut(e: number): number {
    if (e === 0 || e === 1) return e;
    return (e *= 2) < 1 ? 0.5 * Math.pow(1024, e - 1) : 0.5 * (-Math.pow(2, -10 * (e - 1)) + 2);
  },
  circIn(e: number): number {
    return 1 - Math.sqrt(Math.max(0, 1 - e * e));
  },
  circOut(e: number): number {
    return Math.sqrt(Math.max(0, 1 - --e * e));
  },
  elasticOut(e: number): number {
    if (e === 0 || e === 1) return e;
    const i = 1;
    const r = 0.4;
    const t = r / 4;
    return i * Math.pow(2, -10 * e) * Math.sin(((e - t) * 2 * Math.PI) / r) + 1;
  },
  backIn(e: number): number {
    const t = 1.70158;
    return e * e * ((t + 1) * e - t);
  },
  backOut(e: number): number {
    const t = 1.70158;
    return --e * e * ((t + 1) * e + t) + 1;
  },
  backInOut(e: number): number {
    const t = 2.5949095;
    return (e *= 2) < 1 ? 0.5 * e * e * ((t + 1) * e - t) : 0.5 * ((e -= 2) * e * ((t + 1) * e + t) + 2);
  },
};

export const math = {
  PI: Math.PI,
  PI2: Math.PI * 2,
  HALF_PI: Math.PI * 0.5,
  DEG2RAD: Math.PI / 180,
  RAD2DEG: 180 / Math.PI,

  step(edge: number, x: number): number {
    return x < edge ? 0 : 1;
  },
  clamp(val: number, min: number, max: number): number {
    return val < min ? min : val > max ? max : val;
  },
  mix(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  },
  cMix(a: number, b: number, t: number): number {
    return a + (b - a) * this.clamp(t, 0, 1);
  },
  unMix(a: number, b: number, v: number): number {
    return b === a ? 0 : (v - a) / (b - a);
  },
  cUnMix(a: number, b: number, v: number): number {
    return this.clamp(this.unMix(a, b, v), 0, 1);
  },
  saturate(v: number): number {
    return this.clamp(v, 0, 1);
  },
  fit(v: number, minIn: number, maxIn: number, minOut: number, maxOut: number, easeFn?: EaseFn): number {
    let t = this.cUnMix(minIn, maxIn, v);
    if (easeFn) t = easeFn(t);
    return minOut + t * (maxOut - minOut);
  },
  unClampedFit(v: number, minIn: number, maxIn: number, minOut: number, maxOut: number, easeFn?: EaseFn): number {
    let t = this.unMix(minIn, maxIn, v);
    if (easeFn) t = easeFn(t);
    return minOut + t * (maxOut - minOut);
  },
  loop(v: number, min: number, max: number): number {
    v -= min;
    max -= min;
    return (v < 0 ? (max - (Math.abs(v) % max)) % max : v % max) + min;
  },
  smoothstep(edge0: number, edge1: number, x: number): number {
    const t = this.cUnMix(edge0, edge1, x);
    return t * t * (3 - 2 * t);
  },
  fract(v: number): number {
    return v - Math.floor(v);
  },
  hash(n: number): number {
    return this.fract(Math.sin(n) * 43758.5453123);
  },
  hash2(x: number, y: number): number {
    return this.fract(Math.sin(x * 12.9898 + y * 4.1414) * 43758.5453);
  },
  isPowerOfTwo(v: number): boolean {
    return (v & -v) === v;
  },
  powerTwoCeilingBase(v: number): number {
    return Math.ceil(Math.log(v) / Math.log(2));
  },
  powerTwoCeiling(v: number): number {
    return this.isPowerOfTwo(v) ? v : 1 << this.powerTwoCeilingBase(v);
  },
  cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  },
};

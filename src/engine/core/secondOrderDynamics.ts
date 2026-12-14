export interface VectorLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  clone(): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  copy(v: any): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  add(v: any): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sub(v: any): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  multiplyScalar(s: number): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  divideScalar(s: number): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setScalar(s: number): any;
}

export class SecondOrderDynamics<T extends number | VectorLike> {
  target0: T;
  target: T;
  prevTarget: T;
  value: T;
  valueVel: T;

  private k1 = 0;
  private k2 = 0;
  private k3 = 0;
  private _f = 1.5;
  private _z = 0.8;
  private _r = 2;
  private _w = 0;
  private _d = 0;
  private _k1Stable = 0;
  private _k2Stable = 0;
  private _targetVelCache!: VectorLike;
  private _cache1!: VectorLike;
  private _cache2!: VectorLike;
  readonly isVector: boolean;
  readonly isRobust: boolean;

  constructor(initial: T, f = 1.5, z = 0.8, r = 2, robust = true) {
    this.isRobust = robust;
    this.isVector = typeof initial === "object";
    this.setFZR(f, z, r);

    if (this.isVector) {
      const v = initial as VectorLike;
      this.target = initial;
      this.target0 = v.clone() as T;
      this.prevTarget = v.clone() as T;
      this.value = v.clone() as T;
      this.valueVel = v.clone().setScalar(0) as T;
      this._targetVelCache = (this.valueVel as VectorLike).clone();
      this._cache1 = (this.valueVel as VectorLike).clone();
      this._cache2 = (this.valueVel as VectorLike).clone();
    } else {
      this.target0 = initial;
      this.prevTarget = initial;
      this.target = initial;
      this.value = initial;
      this.valueVel = 0 as T;
    }
  }

  setFZR(f = this._f, z = this._z, r = this._r) {
    this._f = f;
    this._z = z;
    this._r = r;
    const w = Math.PI * 2 * f;
    if (this.isRobust) {
      this._w = w;
      this._d = this._w * Math.sqrt(Math.abs(z * z - 1));
    }
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / (w * w);
    this.k3 = (r * z) / w;
  }

  reset(nextTarget?: T) {
    if (this.isVector) {
      const t = (nextTarget ?? this.target0) as VectorLike;
      (this.valueVel as VectorLike).setScalar(0);
      (this.prevTarget as VectorLike).copy(t);
      (this.target as VectorLike).copy(t);
      (this.value as VectorLike).copy(t);
    } else {
      const t = (nextTarget ?? this.target0) as number;
      this.valueVel = 0 as T;
      this.prevTarget = t as T;
      this.target = t as T;
      this.value = t as T;
    }
  }

  private _computeStable(dt: number) {
    if (!this.isRobust) {
      this._k1Stable = this.k1;
      this._k2Stable = Math.max(this.k2, (1.1 * dt * dt) / 4 + (dt * this.k1) / 2);
      return;
    }
    if (this._w * dt < this._z) {
      this._k1Stable = this.k1;
      this._k2Stable = Math.max(this.k2, (dt * dt) / 2 + (dt * this.k1) / 2, dt * this.k1);
    } else {
      const t1 = Math.exp(-this._z * this._w * dt);
      const alpha =
        2 * t1 * (this._z <= 1 ? Math.cos(dt * this._d) : Math.cosh(dt * this._d));
      const beta = t1 * t1;
      const t2 = dt / (1 + beta - alpha);
      this._k1Stable = (1 - beta) * t2;
      this._k2Stable = dt * t2;
    }
  }

  update(dt: number, nextTarget?: number) {
    if (dt <= 0) return;
    if (this.isVector) {
      const target = this.target as VectorLike;
      const prev = this.prevTarget as VectorLike;
      const val = this.value as VectorLike;
      const vel = this.valueVel as VectorLike;
      this._targetVelCache.copy(target).sub(prev).divideScalar(dt);
      prev.copy(target);
      this._computeStable(dt);
      val.add(this._cache1.copy(vel).multiplyScalar(dt));
      this._cache1
        .copy(target)
        .add(this._targetVelCache.multiplyScalar(this.k3))
        .sub(val)
        .sub(this._cache2.copy(vel).multiplyScalar(this._k1Stable))
        .multiplyScalar(dt / this._k2Stable);
      vel.add(this._cache1);
    } else {
      const t = nextTarget ?? (this.target as number);
      const velNum = this.valueVel as number;
      const valNum = this.value as number;
      const dx = (t - (this.prevTarget as number)) / dt;
      this.prevTarget = t as T;
      this._computeStable(dt);
      const nextVal = valNum + velNum * dt;
      const nextVel =
        velNum +
        ((t + this.k3 * dx - nextVal - this._k1Stable * velNum) * dt) / this._k2Stable;
      this.value = nextVal as T;
      this.valueVel = nextVel as T;
    }
  }
}

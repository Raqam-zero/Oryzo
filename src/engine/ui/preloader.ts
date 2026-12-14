import { Camera } from "three";
import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";

const MIN_PRELOAD_DURATION = 1;
const PERCENT_BETWEEN_INIT_AND_START = 0.1;
const MIN_DURATION_BETWEEN_INIT_AND_START = 0.1;
const PRELOADER_COLOR = "#FDCA83";
const CIRCLE_BEZIER_OFFSET = ((Math.sqrt(2) - 1) * 4) / 3;

class PreloaderController {
  private _domContainer: HTMLElement | null = null;
  private _canvas: HTMLCanvasElement | null = null;
  private _ctx: CanvasRenderingContext2D | null = null;
  private _gradientCache: HTMLCanvasElement | null = null;
  private _tmpCamera = new Camera();

  private _compileList: typeof properties.compileList = [];
  private _totalToCompile = 0;
  private _compiledCount = 0;
  private _isActive = true;
  private _initCallback: (() => void) | null = null;
  private _startCallback: (() => void) | null = null;
  private _targetPercent = 0;
  private _percent = 0;
  private _initToStartPercent = 0;
  private _preloaderTime = 0;

  preInit() {
    this._domContainer = document.getElementById("preloader");
    if (this._domContainer) {
      this._domContainer.style.display = "";
    }
    this._canvas = document.getElementById("preloader-canvas") as HTMLCanvasElement | null;
    this._ctx = this._canvas?.getContext("2d") ?? null;
    this._isActive = true;
    this._targetPercent = 0;
    this._percent = 0;
    this._initToStartPercent = 0;
    this._preloaderTime = 0;
    this._compiledCount = 0;
    this._totalToCompile = 0;

    this._gradientCache = document.createElement("canvas");
    this._gradientCache.width = 255;
    this._gradientCache.height = 255;
    const gctx = this._gradientCache.getContext("2d");
    if (gctx) {
      const grad = gctx.createRadialGradient(127.5, 127.5, 0, 127.5, 127.5, 128);
      grad.addColorStop(0, "rgba(255,255,255,0.18)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 255, 255);
    }
  }

  show(onInit: () => void, onStart: () => void) {
    this._initCallback = onInit;
    this._startCallback = onStart;
    this._isActive = true;
    properties.loader.start((p) => {
      this._targetPercent = p;
    });
  }

  hide() {
    if (settings.SKIP_ANIMATION) {
      this._isActive = false;
      if (this._domContainer) this._domContainer.style.display = "none";
    }
  }

  resize(width: number, height: number) {
    if (this._isActive && this._canvas) {
      this._canvas.width = width * settings.DPR;
      this._canvas.height = height * settings.DPR;
    }
  }

  update(dt: number) {
    if (!this._isActive || !this._ctx || !this._domContainer) return;

    this._preloaderTime += dt;
    this._percent = Math.min(
      this._targetPercent,
      this._percent +
        (settings.SKIP_ANIMATION ? 1 : this._targetPercent > this._percent ? dt : 0) /
          MIN_PRELOAD_DURATION
    );

    if (this._targetPercent === 1) {
      if (!properties.hasInitialized) {
        this._initCallback?.();
        this._compileList = properties.compileList.splice(0, properties.compileList.length);
        this._totalToCompile = this._compileList.length;
      }

      const targetCompileRatio =
        this._totalToCompile === 0 ? 1 : this._compiledCount / this._totalToCompile;

      this._initToStartPercent = Math.min(
        targetCompileRatio,
        this._initToStartPercent +
          (settings.SKIP_ANIMATION ? 1 : this._percent === 1 ? dt : 0) /
            MIN_DURATION_BETWEEN_INIT_AND_START
      );

      if (this._compileList.length && properties.renderer) {
        const obj = this._compileList.shift();
        if (obj) {
          properties.renderer
            .compileAsync(obj, this._tmpCamera)
            .then(() => {
              this._compiledCount++;
            })
            .catch(() => {
              this._compiledCount++;
            });
        }
      }

      if (!properties.hasStarted && this._initToStartPercent === 1) {
        this._startCallback?.();
      }
    }

    const totalRatio =
      this._initToStartPercent * PERCENT_BETWEEN_INIT_AND_START +
      this._percent * (1 - PERCENT_BETWEEN_INIT_AND_START);
    const fadeOut = math.fit(properties.startTime, 0, 1, 0, 1);
    const alpha = 1 - fadeOut;
    const vw = properties.viewportWidth;
    const vh = properties.viewportHeight;
    const offsetY = properties.useMobileLayout ? vh * 0.03 : 0;

    const ctx = this._ctx;
    ctx.save();
    const outerRadius =
      vh *
      0.21 *
      (properties.useMobileLayout ? 0.72 : 1) *
      math.fit(this._preloaderTime, 0.2, 0.7, 0.2, 1, ease.backOut);
    const innerRadius =
      outerRadius *
      math.fit(fadeOut, 0, 0.3, 239 / 520, 466 / 536, ease.sineOut) *
      math.fit(this._preloaderTime, 0.2, 0.9, 0.2, 1, ease.backOut);

    ctx.scale(settings.DPR, settings.DPR);
    ctx.clearRect(0, 0, vw, vh);

    const circum = outerRadius * 2 * Math.PI;
    const dashLen = circum / 300;
    const rot = (properties.time / Math.max(1, circum)) * 100;
    const startAngle = -Math.PI / 2;

    ctx.translate(vw * 0.5, vh * 0.5 + offsetY);
    ctx.strokeStyle = PRELOADER_COLOR;
    ctx.lineWidth = 2;
    ctx.setLineDash([dashLen, dashLen]);

    const halfH = vh / 2;
    ctx.strokeStyle = "#ffedd7";
    ctx.globalAlpha = alpha * math.fit(this._preloaderTime, 0.5, 1, 0, 1);
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius, startAngle, Math.PI * 2 * totalRatio + startAngle);
    ctx.arc(0, 0, innerRadius, Math.PI * 2 * totalRatio + startAngle, startAngle, true);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(-outerRadius, -halfH);
    ctx.lineTo(-outerRadius, halfH);
    ctx.moveTo(-innerRadius, -halfH);
    ctx.lineTo(-innerRadius, halfH);
    ctx.moveTo(innerRadius, -halfH);
    ctx.lineTo(innerRadius, halfH);
    ctx.moveTo(outerRadius, -halfH);
    ctx.lineTo(outerRadius, halfH);
    ctx.moveTo(-halfH, -outerRadius);
    ctx.lineTo(halfH, -outerRadius);
    ctx.moveTo(-halfH, -innerRadius);
    ctx.lineTo(halfH, -innerRadius);
    ctx.moveTo(-halfH, innerRadius);
    ctx.lineTo(halfH, innerRadius);
    ctx.moveTo(-halfH, outerRadius);
    ctx.lineTo(halfH, outerRadius);
    ctx.stroke();

    if (this._gradientCache) {
      ctx.globalCompositeOperation = "source-in";
      ctx.globalAlpha = alpha;
      ctx.drawImage(this._gradientCache, -vh / 2, -vh / 2, vh, vh);
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = PRELOADER_COLOR;
    ctx.globalAlpha = math.fit(fadeOut, 0, 1, 1, 0);

    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, innerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const outerHandle = outerRadius * CIRCLE_BEZIER_OFFSET;
    const innerHandle = innerRadius * CIRCLE_BEZIER_OFFSET;
    ctx.strokeStyle = "#FF8539";
    ctx.fillStyle = "#FF8539";
    ctx.setLineDash([]);

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.rotate((Math.PI / 2) * i);
      ctx.moveTo(outerRadius, -outerHandle);
      ctx.lineTo(outerRadius, outerHandle);
      ctx.moveTo(innerRadius, -innerHandle);
      ctx.lineTo(innerRadius, innerHandle);
    }
    ctx.stroke();
    ctx.restore();

    const dotOuter = (5 * vh) / 1080;
    const dotInner = (3 * vh) / 1080;
    ctx.save();
    for (let i = 0; i < 4; i++) {
      ctx.rotate((Math.PI / 2) * i);
      ctx.beginPath();
      ctx.arc(innerRadius, -innerHandle, dotInner, 0, Math.PI * 2);
      ctx.arc(innerRadius, innerHandle, dotInner, 0, Math.PI * 2);
      ctx.rect(innerRadius - dotInner, -dotInner, dotInner * 2, dotInner * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(outerRadius, -outerHandle, dotOuter, 0, Math.PI * 2);
      ctx.arc(outerRadius, outerHandle, dotOuter, 0, Math.PI * 2);
      ctx.rect(outerRadius - dotOuter, -dotOuter, dotOuter * 2, dotOuter * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    if (fadeOut === 1) {
      this._isActive = false;
      this._domContainer.style.display = "none";
    }
  }
}

export const preloader = new PreloaderController();

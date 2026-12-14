import { Color, Vector4 } from "three";
import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { settings } from "../core/settings";
import { blurBox } from "../webgl/blur";
import { sketches } from "../webgl/sketches";
import { tableScene } from "../webgl/tableScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { siteFooter } from "../ui/siteFooter";
import { siteHeader } from "../ui/siteHeader";

const CIRCLE_BEZIER_OFFSET = ((Math.sqrt(2) - 1) * 4) / 3;
const COASTER_INNER_RADIUS_SCALE = 0.8;
const LOGO_O_INNER_RADIUS_SCALE = 96 / 174;
const LOGO_REF_WIDTH = 1804;
const LOGO_REF_HEIGHT = 388;

class FeaturesCurveCanvasController {
  showRatio = 0;
  hideRatio = 0;
  expandRatio = 0;

  private _canvas!: HTMLCanvasElement;
  private _ctx!: CanvasRenderingContext2D;
  private _quarterCircleCanvas!: HTMLCanvasElement;
  private _quarterCircleCtx!: CanvasRenderingContext2D;
  private _gradientCache!: HTMLCanvasElement;
  private _canvasWidth = 0;
  private _canvasHeight = 0;
  private _coasterDefaultOuterRadius = 0;
  private _logoExpandedOuterRadius = 0;
  private _needsRedrawQuarterCircle = true;
  private _needsReRender = true;
  private _logoExpandRatio = 0;
  private _logoRatio = 0;
  private _arcRatio = 1;
  private _viewWidth = 0;
  private _controlCircleRadius = 3;
  private _controlSquareOuterHalfSize = 4;
  private _controlSquareInnerHalfSize = 3;

  get logoExpandRatio() {
    return this._logoExpandRatio;
  }
  set logoExpandRatio(v: number) {
    if (v !== this._logoExpandRatio) {
      this._logoExpandRatio = v;
      this._needsRedrawQuarterCircle = true;
    }
  }

  get arcRatio() {
    return this._arcRatio;
  }
  set arcRatio(v: number) {
    if (v !== this._arcRatio) {
      this._arcRatio = v;
      this._needsRedrawQuarterCircle = true;
    }
  }

  get logoRatio() {
    return this._logoRatio;
  }
  set logoRatio(v: number) {
    if (v !== this._logoRatio) {
      this._logoRatio = v;
      this._needsRedrawQuarterCircle = true;
    }
  }

  get viewWidth() {
    return this._viewWidth;
  }
  set viewWidth(v: number) {
    if (v !== this._viewWidth) {
      this._viewWidth = v;
      this._needsReRender = true;
    }
  }

  init(rootEl: HTMLElement) {
    this._canvas = rootEl.querySelector<HTMLCanvasElement>("#features-curve-canvas")!;
    this._ctx = this._canvas.getContext("2d")!;
    this._quarterCircleCanvas = document.createElement("canvas");
    this._quarterCircleCtx = this._quarterCircleCanvas.getContext("2d")!;
    this._gradientCache = document.createElement("canvas");
    this._gradientCache.width = 255;
    this._gradientCache.height = 255;
    const gctx = this._gradientCache.getContext("2d")!;
    const grad = gctx.createRadialGradient(127.5, 127.5, 0, 127.5, 127.5, 128);
    grad.addColorStop(0, "rgba(255,255,255,0.3)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 255, 255);
  }

  resize() {
    const r = this._canvas.getBoundingClientRect();
    this._canvasWidth = r.width;
    this._canvasHeight = r.height;
    if (properties.useMobileLayout) {
      this._controlCircleRadius = 2;
      this._controlSquareOuterHalfSize = 2;
      this._controlSquareInnerHalfSize = 1;
    } else {
      this._controlCircleRadius = 3;
      this._controlSquareOuterHalfSize = 4;
      this._controlSquareInnerHalfSize = 3;
    }
    this._coasterDefaultOuterRadius = this._canvasHeight / 5 / 2;
    this._logoExpandedOuterRadius =
      ((((this._canvasWidth - properties.paddingX * 2) / LOGO_REF_WIDTH) * LOGO_REF_HEIGHT) / 2);

    const dpr = settings.DPR;
    this._canvas.width = Math.ceil(this._canvasWidth * dpr);
    this._canvas.height = Math.ceil(this._canvasHeight * dpr);
    this._quarterCircleCanvas.width = this._quarterCircleCanvas.height = Math.ceil(
      Math.ceil(this._canvasHeight + this._controlSquareOuterHalfSize + 2) * dpr
    );
    this._needsRedrawQuarterCircle = true;
    this._needsReRender = true;
  }

  private _drawBezierCurve(
    x0: number,
    y0: number,
    cx0: number,
    cy0: number,
    cx1: number,
    cy1: number,
    x1: number,
    y1: number
  ) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const chord = Math.sqrt(dx * dx + dy * dy);
    const h0 = Math.sqrt((cx0 - x0) ** 2 + (cy0 - y0) ** 2);
    const h1 = Math.sqrt((cx1 - x1) ** 2 + (cy1 - y1) ** 2);
    const approx = chord + (h0 + h1) * 0.5;
    const q = this._quarterCircleCtx;
    q.lineDashOffset = -approx / 4 + properties.time;
    q.beginPath();
    q.moveTo(x0, y0);
    q.bezierCurveTo(cx0, cy0, cx1, cy1, x1, y1);
    q.stroke();
  }

  private _drawControlLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    circleR: number,
    squareHalf: number
  ) {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const q = this._quarterCircleCtx;
    q.beginPath();
    q.moveTo(mx, my);
    q.lineTo(x0, y0);
    q.moveTo(mx, my);
    q.lineTo(x1, y1);
    q.stroke();
    q.beginPath();
    q.arc(x0, y0, circleR, 0, Math.PI * 2);
    q.arc(x1, y1, circleR, 0, Math.PI * 2);
    q.rect(mx - squareHalf, my - squareHalf, squareHalf * 2, squareHalf * 2);
    q.fill();
  }

  update() {
    const opacity = this.showRatio * (1 - this.hideRatio);
    const visible = opacity > 0;
    this._canvas.style.visibility = visible ? "visible" : "hidden";
    this._canvas.style.opacity = String(opacity);

    if (!visible || (!this._needsRedrawQuarterCircle && !this._needsReRender)) return;
    this._needsReRender = false;

    const vh = properties.viewportHeight;
    const outEased = math.fit(this.logoExpandRatio, 0.1, 1, 0, 1, ease.backInOut);
    const inEased = math.fit(this.logoExpandRatio, 0, 0.9, 0, 1, ease.backInOut);
    const logoEased = ease.expoInOut(this.logoRatio);
    const dpr = settings.DPR;
    const ctx = this._ctx;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, this._canvasWidth, this._canvasHeight);
    ctx.lineWidth = 1;
    const centerX = properties.useMobileLayout
      ? properties.viewportWidth / 2
      : properties.viewportWidth - this._viewWidth / 2;
    ctx.translate(centerX, this._canvasHeight / 2 - 2);
    ctx.setLineDash([3, 3]);

    const outerR = math.fit(outEased, 0, 1, this._coasterDefaultOuterRadius, this._logoExpandedOuterRadius);
    const innerR = math.fit(
      inEased,
      0,
      1,
      this._coasterDefaultOuterRadius * COASTER_INNER_RADIUS_SCALE,
      this._logoExpandedOuterRadius * LOGO_O_INNER_RADIUS_SCALE
    );

    if (this._needsRedrawQuarterCircle) {
      this._needsRedrawQuarterCircle = false;
      const q = this._quarterCircleCtx;
      q.clearRect(0, 0, this._quarterCircleCanvas.width, this._quarterCircleCanvas.height);
      q.setLineDash([3, 3]);
      q.save();
      q.scale(dpr, dpr);
      q.strokeStyle = "#fff";
      const oh = outerR * CIRCLE_BEZIER_OFFSET * this._arcRatio;
      const ih = innerR * CIRCLE_BEZIER_OFFSET * this._arcRatio;
      this._drawBezierCurve(outerR, 0, outerR, oh, oh, outerR, 0, outerR);
      this._drawBezierCurve(innerR, 0, innerR, ih, ih, innerR, 0, innerR);

      q.strokeStyle = "#FF8539";
      q.fillStyle = "#FF8539";
      this._drawControlLine(
        outerR,
        -oh,
        outerR,
        oh,
        this._controlCircleRadius,
        this._controlSquareOuterHalfSize
      );
      this._drawControlLine(
        oh,
        outerR,
        -oh,
        outerR,
        this._controlCircleRadius,
        this._controlSquareOuterHalfSize
      );
      this._drawControlLine(
        innerR,
        -ih,
        innerR,
        ih,
        this._controlCircleRadius,
        this._controlSquareInnerHalfSize
      );
      this._drawControlLine(
        ih,
        innerR,
        -ih,
        innerR,
        this._controlCircleRadius,
        this._controlSquareInnerHalfSize
      );
      q.restore();
    }

    const halfH = vh / 2;
    if (this.logoRatio < 1) {
      ctx.strokeStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(-outerR, -halfH);
      ctx.lineTo(-outerR, halfH);
      ctx.moveTo(-innerR, -halfH);
      ctx.lineTo(-innerR, halfH);
      ctx.moveTo(innerR, -halfH);
      ctx.lineTo(innerR, halfH);
      ctx.moveTo(outerR, -halfH);
      ctx.lineTo(outerR, halfH);
      ctx.moveTo(-halfH, -outerR);
      ctx.lineTo(halfH, -outerR);
      ctx.moveTo(-halfH, -innerR);
      ctx.lineTo(halfH, -innerR);
      ctx.moveTo(-halfH, innerR);
      ctx.lineTo(halfH, innerR);
      ctx.moveTo(-halfH, outerR);
      ctx.lineTo(halfH, outerR);
      ctx.stroke();

      ctx.globalCompositeOperation = "source-in";
      ctx.globalAlpha = 1 - this.logoRatio;
      ctx.drawImage(this._gradientCache, -vh / 2, -vh / 2, vh, vh);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    const ringCount = this.logoRatio > 0 ? 2 : 1;
    const splitX = math.fit(logoEased, 0, 1, 0, this._viewWidth / 2 - outerR - properties.paddingX + 2);
    for (let i = 0; i < ringCount; i++) {
      ctx.save();
      ctx.globalAlpha = i === 0 ? 1 : this.logoRatio;
      ctx.translate(splitX * (i * 2 - 1), 0);
      for (let qIdx = 0; qIdx < 4; qIdx++) {
        ctx.save();
        ctx.rotate((Math.PI / 2) * qIdx);
        ctx.scale(1 / dpr, 1 / dpr);
        ctx.drawImage(this._quarterCircleCanvas, -0.25, -0.25);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}

const featuresSectionCurveCanvas = new FeaturesCurveCanvasController();

const SKETCH_ORDERS = [0, 3, 1, 4, 2, 5];

class FeaturesSectionCurveController {
  domContainer!: HTMLElement;
  domLogoWrapper!: HTMLElement;
  domLogo!: HTMLElement;
  animation = 0;
  ratio = 0;

  private _logoEndScale = 1;
  private _logoEndOffsetY = 0;
  private _logoColor = new Color();
  private _logoColorTo = new Color("#4d3e36");
  private _sketchTime = 0;
  private _sketchShowRatio = 0;

  preInit(rootEl: HTMLElement) {
    this.domContainer = rootEl.querySelector('.features-item[data-class="curve"]')!;
    this.domLogoWrapper = rootEl.querySelector("#features-circular-logo-wrapper")!;
    this.domLogo = rootEl.querySelector("#features-circular-logo")!;
    featuresSectionCurveCanvas.init(rootEl);
  }

  init() {}

  resize() {
    featuresSectionCurveCanvas.resize();
    const h = this.domLogoWrapper.getBoundingClientRect().height;
    this._logoEndScale = (properties.viewportHeight * 0.027) / Math.max(1, h);
    this._logoEndOffsetY = (5.75 * 1080) / Math.max(1, properties.viewportHeight);
  }

  update(dt: number) {
    const t = this.animation;
    const itemRange = scrollManager.getDomRange(this.domContainer);

    featuresSectionCurveCanvas.showRatio = math.fit(t, 0, 1, 0, 1);
    featuresSectionCurveCanvas.viewWidth = math.fit(
      t,
      1,
      1.5,
      properties.viewportWidth - itemRange.width,
      properties.viewportWidth
    );
    featuresSectionCurveCanvas.expandRatio = math.fit(t, 1, 2, 0, 0);
    featuresSectionCurveCanvas.logoExpandRatio = math.fit(t, 1.5, 2.5, 0, 1);
    featuresSectionCurveCanvas.logoRatio = math.fit(t, 2.25, 3, 0, 1);
    featuresSectionCurveCanvas.hideRatio = math.fit(t, 3, 3.5, 0, 1);
    featuresSectionCurveCanvas.arcRatio =
      1 +
      (Math.sin(properties.time * 5) * 0.5 + 0.5) *
        0.4 *
        math.fit(t, 0.5, 0.75, 0, 1) *
        math.fit(t, 1.25, 1.5, 1, 0);
    featuresSectionCurveCanvas.update();

    let logoOp = math.fit(t, 2.5, 3, 0, 0.1);
    logoOp = math.fit(t, 3.5, 4, logoOp, 0.3);
    logoOp = math.fit(t, 4, 5, logoOp, 0);

    const offY = math.fit(t, 3.75, 4, 0, this._logoEndOffsetY - 4, ease.cubicOut);
    const scale = math.fit(t, 3.5, 4, 1, this._logoEndScale, ease.cubicOut);

    tableScene.encryptionCameraZoom = scale / this._logoEndScale;
    this._logoColor.setStyle("#ffedd7").lerp(this._logoColorTo, math.fit(t, 3.5, 4, 0, 1));
    this.domLogo.style.opacity = String(logoOp);
    this.domLogo.style.transform = `translateY(${offY}px) scale(${scale})`;
    this.domLogo.style.color = this._logoColor.getStyle();

    if (this.animation > 0.75 && this.animation < 2.25) {
      const mobile = properties.useMobileLayout;
      const winCount = 4;
      this._sketchTime += dt;
      this._sketchShowRatio = Math.min(this._sketchShowRatio + dt * 0.75, 1);
      sketches.isActive = true;
      sketches.offsetX = mobile
        ? 0
        : -(
            ((properties.viewportWidth - featuresSectionCurveCanvas.viewWidth / 2) /
              properties.viewportWidth) *
              2 -
            1
          );
      sketches.offsetY = 0;

      const mx =
        (properties.viewportWidth / Math.max(1, properties.viewportHeight)) *
        input.easedMouseDynamics.default.value.x;
      const my = input.easedMouseDynamics.default.value.y + sketches.offsetY;
      const rMul = mobile ? 0.5 : 1;
      const sMul = mobile ? 0.6 : 1;
      const exitT = math.fit(this.animation, 2, 2.25, 0, 1);
      const alphaScale = math.fit(this.animation, 0.75, 1, 0, 1) * (1 - exitT);

      const list = sketches.list;
      for (let i = 0; i < list.length; i++) {
        const p = list.length > 1 ? i / (list.length - 1) : 0;
        const enter = math.fit(this._sketchShowRatio, p * 0.15, 0.85 + p * 0.15, 0, 1);
        const mesh = list[i];
        const ord = SKETCH_ORDERS[i];
        const cycle = math.loop(this._sketchTime + i, 0, list.length);
        const ang =
          (ord * Math.PI * 2) / list.length +
          this._sketchTime * 0.2 -
          math.fit(enter, 0, 1, 5, 0, ease.expoOut);
        const rad = (0.65 * math.fit(enter, 0, 1, 0.1, 1, ease.backOut) + exitT * 0.7) * rMul;
        const bx = Math.cos(ang) * rad;
        const by = Math.sin(ang) * rad;
        const dx = mx - bx;
        const dy = my - by;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const repulse = math.fit(dist, 1.3, 0.3, 0, 1);

        mesh.position.set(bx - dx * repulse * 0.1, by - dy * repulse * 0.1, 0);
        mesh.opacity = math.fit(Math.abs(cycle - winCount / 2), winCount / 2, 0, 0.05, 0.3) * alphaScale;
        mesh.blur = math.fit(
          Math.abs(cycle - winCount / 2),
          winCount / 2,
          (winCount / 2) * 0.25,
          1,
          1 - alphaScale
        );
        mesh.rotation.z = repulse * dx * 0.1;
        mesh.scale.setScalar((0.3333 * math.fit(enter, 0, 1, 0.1, 1, ease.backOut) + exitT * 0.4) * sMul);
      }
    } else {
      sketches.isActive = false;
      this._sketchShowRatio = 0;
    }
  }
}

export const featuresSectionCurve = new FeaturesSectionCurveController();

interface SplitEl extends HTMLElement {
  __splitText?: SplitText;
}

class FeaturesSectionController extends Section {
  private _domInner!: HTMLElement;
  private _domItemListWrapper!: HTMLElement;
  private _domItemList!: NodeListOf<HTMLElement>;
  private _domExtraItemList!: NodeListOf<HTMLElement>;
  private _domTopList!: NodeListOf<HTMLElement>;
  private _domIconList!: NodeListOf<HTMLElement>;
  private _domTaglineList!: NodeListOf<SplitEl>;
  private _domDashlineList!: NodeListOf<HTMLElement>;
  private _domTitleList!: NodeListOf<SplitEl>;
  private _domDescList!: NodeListOf<SplitEl>;
  private _temperatureSlider!: HTMLElement;
  private _titleDescRectList: Vector4[] = [];
  private _topRectList: Vector4[] = [];

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "features");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domItemListWrapper = c.querySelector("#features-items")!;
    this._domItemList = c.querySelectorAll(".features-item");
    this._domExtraItemList = c.querySelectorAll(".features-extra-item");
    this._domTopList = c.querySelectorAll(".features-item-top");
    this._domIconList = c.querySelectorAll(".features-item-icon");
    this._domTaglineList = c.querySelectorAll(".features-item-tagline");
    this._domDashlineList = c.querySelectorAll(".o-dashline");
    this._domTitleList = c.querySelectorAll(".features-item-title");
    this._domDescList = c.querySelectorAll(".features-item-desc");

    for (let i = 0; i < this._domIconList.length; i++) {
      this._domTaglineList[i].__splitText = SplitText.create(this._domTaglineList[i], {
        type: "chars",
        autoSplit: false,
      });
      this._domTitleList[i].__splitText = SplitText.create(this._domTitleList[i], {
        type: "lines,chars",
        autoSplit: false,
        mask: "chars",
      });
      this._domDescList[i].__splitText = SplitText.create(this._domDescList[i], {
        type: "lines",
        autoSplit: false,
        mask: "lines",
      });
    }

    this._temperatureSlider = c.querySelector("#features-temperature-slider")!;
    featuresSectionCurve.preInit(rootEl);

    this._titleDescRectList = [];
    this._topRectList = [];
    for (let i = 0; i < this._domTitleList.length; i++) {
      this._titleDescRectList.push(new Vector4());
      this._topRectList.push(new Vector4());
    }
  }

  override init() {
    super.init();
    featuresSectionCurve.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    featuresSectionCurve.resize();

    const itemsW = this._domItemListWrapper.getBoundingClientRect().width;
    if (properties.useMobileLayout) {
      tableScene.toViewOffsetX = 0;
    } else {
      tableScene.toViewOffsetX = ((properties.viewportWidth - itemsW) / 2 + itemsW) / properties.viewportWidth - 0.5;
    }
    tableScene.toViewOffsetY = 0;

    for (let i = 0; i < this._domIconList.length; i++) {
      resplitText(this._domTaglineList[i].__splitText);
      resplitText(this._domTitleList[i].__splitText);
      resplitText(this._domDescList[i].__splitText);
    }

    for (let i = 0; i < this._domTitleList.length; i++) {
      const topR = this._domTopList[i].getBoundingClientRect();
      const titleR = this._domTitleList[i].getBoundingClientRect();
      const descR = this._domDescList[i].getBoundingClientRect();
      this._topRectList[i].set(topR.x, topR.y, topR.width, topR.height);
      this._titleDescRectList[i].set(titleR.x, titleR.y, titleR.width, titleR.height + descR.height);
    }
  }

  private _updateItem(idx: number, showRatio: number, hideRatio: number) {
    const item = this._domItemList[idx];
    const extra = this._domExtraItemList[idx];
    const alpha = math.fit(showRatio, 0, 0.5, 0, 1) * math.fit(hideRatio, 0.5, 1, 1, 0);
    item.style.opacity = String(alpha);
    item.style.visibility = alpha > 0 ? "visible" : "hidden";

    const tagSplit = this._domTaglineList[idx].__splitText;
    if (tagSplit) {
      for (let i = 0; i < tagSplit.chars.length; i++) {
        const p = tagSplit.chars.length > 1 ? i / (tagSplit.chars.length - 1) : 0;
        const rev = 1 - p;
        const el = tagSplit.chars[i] as HTMLElement;
        el.style.transform = `translate3d(${math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 1, 0, ease.cubicOut)}em, 0,0)`;
        el.style.opacity = String(
          math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 0, 1, ease.cubicOut) *
            math.fit(hideRatio, rev * 0.4, rev * 0.4 + 0.6, 1, 0)
        );
      }
    }

    const titleSplit = this._domTitleList[idx].__splitText;
    if (titleSplit) {
      for (let i = 0; i < titleSplit.chars.length; i++) {
        const p = titleSplit.chars.length > 1 ? i / (titleSplit.chars.length - 1) : 0;
        const el = titleSplit.chars[i] as HTMLElement;
        el.style.transform = `translate3d(0,${math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 1, 0, ease.cubicOut)}em, 0)`;
        el.style.opacity = String(
          math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 0, 1, ease.cubicOut) *
            math.fit(hideRatio, p * 0.4, p * 0.4 + 0.6, 1, 0)
        );
      }
    }

    const descSplit = this._domDescList[idx].__splitText;
    if (descSplit) {
      for (let i = 0; i < descSplit.lines.length; i++) {
        const p = descSplit.lines.length > 1 ? i / (descSplit.lines.length - 1) : 0;
        const rev = 1 - p;
        const el = descSplit.lines[i] as HTMLElement;
        el.style.transform = `translate3d(0,${math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 1, 0, ease.cubicOut)}em, 0)`;
        el.style.opacity = String(
          math.fit(showRatio, p * 0.4, p * 0.4 + 0.6, 0, 1, ease.cubicOut) *
            math.fit(hideRatio, rev * 0.4, rev * 0.4 + 0.6, 1, 0)
        );
      }
    }

    const dash = this._domDashlineList[idx];
    dash.style.width = `${math.fit(showRatio, 0, 1, 0, 100, ease.cubicOut)}%`;
    dash.style.opacity = String(math.fit(hideRatio, 0, 1, 1, 0));

    if (extra) {
      extra.style.opacity = String(alpha);
      extra.style.visibility = alpha > 0 ? "visible" : "hidden";
    }
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const containerRange = scrollManager.getDomRange(this.domContainer);
    const innerRange = scrollManager.getDomRange(this._domInner);
    const itemsRange = scrollManager.getDomRange(this._domItemListWrapper);
    const s = containerRange.showScreenOffset;
    const visible = s > 0 && s < 10.6;

    this.domContainer.style.visibility = visible ? "visible" : "hidden";
    if (s > 0.5) siteHeader.changeNav("features");

    if (s > 7) {
      const footerScroll = math.fit(s, 7, 8, 0, 1);
      if (mobile) siteFooter.setScroll("right", 0, footerScroll);
      else siteFooter.setScroll("center", 0, footerScroll);
    }

    if (visible) {
      let activeIdx = 0;
      const in0 = math.fit(s, 0.5, 1.125, 0, 1);
      const out0 = math.fit(s, 1.875, 2.5, 0, 1);
      this._updateItem(0, in0, out0);

      const in1 = math.fit(s, 2.5, 3.125, 0, 1);
      const out1 = math.fit(s, 3.875, 4.5, 0, 1);
      this._updateItem(1, in1, out1);
      if (in1 > 0 && out1 <= 1) activeIdx = 1;
      this._temperatureSlider.style.opacity = String(in1 * (1 - out1));

      const in2 = math.fit(s, 4.5, 5.125, 0, 1);
      const out2 = math.fit(s, 5.875, 6.5, 0, 1);
      this._updateItem(2, in2, out2);
      if (in2 > 0 && out2 <= 1) activeIdx = 2;

      const a = math.fit(in0 * 1.5, 0, 1, 0, 1);
      const b = math.fit(in0 * 1.5, 0.5, 1.5, 0, 1);
      const c = math.fit(out2 * 1.5, 0.5, 1.5, 0, 1);
      const d = math.fit(out2 * 1.5, 0, 1, 0, 1);

      blurBox.anchor(itemsRange);
      if (mobile) {
        blurBox.useExtra = true;
        const rMain = this._titleDescRectList[activeIdx];
        blurBox.x = rMain.x;
        blurBox.y = rMain.y;
        blurBox.width = rMain.z;
        blurBox.height = rMain.w;
        blurBox.posB.set(0, rMain.w);
        blurBox.outline = 1;

        const rTop = this._topRectList[activeIdx];
        blurBox.extra.x = rTop.x;
        blurBox.extra.y = rTop.y;
        blurBox.extra.width = rTop.z;
        blurBox.extra.height = rTop.w;
        blurBox.extra.posA.set(0, 0);
        blurBox.extra.posB.set(0, rTop.w);
        blurBox.extra.outline = 1;
      } else {
        blurBox.x = math.fit(in0 * (1 - out2), 0, 1, -itemsRange.width * 0.2, 0, ease.cubicOut);
        blurBox.y = itemsRange.screenY - innerRange.screenY;
        blurBox.posB.set(itemsRange.width * in0, 0);
      }

      blurBox.color.setStyle("#687952");
      blurBox.colorAlphaA = 0.15 * math.fit(a, 0, 0.75, 0, 1) * math.fit(c, 0, 0.75, 1, 0);
      blurBox.colorAlphaB = 0.15 * math.fit(b, 0, 0.75, 0, 1) * math.fit(d, 0, 0.75, 1, 0);
      blurBox.blurRadiusA = 0.08 * math.fit(a, 0.25, 1, 0, 1) * math.fit(c, 0.25, 1, 1, 0);
      blurBox.blurRadiusB = 0.08 * math.fit(b, 0.25, 1, 0, 0.2) * math.fit(d, 0.25, 1, 1, 0);

      if (mobile) {
        blurBox.extra.color.copy(blurBox.color);
        blurBox.extra.colorAlphaA = blurBox.colorAlphaA;
        blurBox.extra.colorAlphaB = blurBox.colorAlphaB;
        blurBox.extra.blurRadiusA = blurBox.blurRadiusA;
        blurBox.extra.blurRadiusB = blurBox.blurRadiusB;
      }
    } else {
      for (let i = 0; i < this._domItemList.length; i++) {
        this._updateItem(i, 0, 0);
      }
    }

    let tAnim = math.fit(s, 0, 1.45, tableScene.animation, 4);
    tAnim = math.fit(s, 1.55, 3.45, tAnim, 5);
    tAnim = math.fit(s, 3.55, 5, tAnim, 6);
    tableScene.animation = tAnim;

    let cAnim = math.fit(s, 4.5, 5.125, 0, 1);
    cAnim = math.fit(s, 5.875, 7, cAnim, 2);
    cAnim = math.fit(s, 7, 8.5, cAnim, 3);
    cAnim = math.fit(s, 8.5, 10.5, cAnim, 4);
    cAnim = math.fit(s, 10.5, 10.6, cAnim, 5);
    featuresSectionCurve.animation = cAnim;
    featuresSectionCurve.update(dt);
  }
}

export const featuresSection = new FeaturesSectionController();

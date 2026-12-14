import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { tableGripMicro, tableGripMicroWaterBear } from "../webgl/tableGrip";
import { tableScene } from "../webgl/tableScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";

class GripSectionController extends Section {
  private _domInner!: HTMLElement;
  private _domTagline!: HTMLElement;
  private _domTaglineSplit!: SplitText;
  private _domTitle!: HTMLElement;
  private _domTitleSplit!: SplitText;
  private _domDesc!: HTMLElement;
  private _domDescSplit!: SplitText;
  private _domZoomBox!: HTMLElement;
  private _domZoomBoxInner!: HTMLElement;
  private _domZoomBoxImg!: HTMLElement;
  private _domZoomBoxContent!: HTMLElement;
  private _domZoomBoxContentBg!: HTMLElement;
  private _domZoomBoxContentLabel!: HTMLElement;
  private _domCoeff!: HTMLElement;
  private _domInstruction!: HTMLElement;
  private _domInstructionWheel!: HTMLElement;
  private _domInstructionWheelCircle!: HTMLElement;
  private _domInstructionIcon!: HTMLElement;

  private _wheelWidth = 0;
  private _isDragging = false;
  private _zoomBoxContentHeight = 0;
  private _zoomBoxWidth = 0;
  private _zoomBoxHeight = 0;
  private _zoomBoxX = 0;
  private _zoomBoxTargetX = 0;
  private _prevZoomBoxX = 0;
  private _accumulatedOffsetX = 0;
  private _maxZoomBoxDragRange = 1;
  private _coeffRand = -1;
  private _mouseOffsetX = 0;
  private _mouseOffsetY = 0;
  private _mouseOffsetTargetX = 0;
  private _mouseOffsetTargetY = 0;
  private _mouseIsInside = false;
  private _hasDragged = false;
  private _instructionDraggedTime = 0;
  private _zoomBoxLocalOffsetX = 0;
  private _zoomBoxLocalOffsetY = 0;
  private _zoomBoxImgWidth = 0;
  private _zoomBoxImgHeight = 0;
  private _isDraggable = false;
  private _downUnsub: (() => void) | null = null;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "grip");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domTagline = c.querySelector("#grip-tagline")!;
    this._domTaglineSplit = SplitText.create(this._domTagline, {
      type: "words",
      autoSplit: false,
      mask: "words",
    });
    this._domTitle = c.querySelector("#grip-title")!;
    this._domTitleSplit = SplitText.create(this._domTitle, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domDesc = c.querySelector("#grip-desc")!;
    this._domDescSplit = SplitText.create(this._domDesc, {
      type: "lines",
      autoSplit: false,
      mask: "lines",
    });
    this._domZoomBox = c.querySelector("#grip-zoom-box")!;
    this._domZoomBoxInner = c.querySelector("#grip-zoom-box__inner")!;
    this._domZoomBoxImg = c.querySelector("#grip-zoom-box__image")!;
    this._domZoomBoxContent = c.querySelector("#grip-zoom-box__content")!;
    this._domZoomBoxContentBg = c.querySelector("#grip-zoom-box__content-bg")!;
    this._domZoomBoxContentLabel = c.querySelector("#grip-zoom-box__content-label")!;
    this._domCoeff = c.querySelector("#grip-zoom-box__content-coeff")!;
    this._domInstruction = c.querySelector("#grip-instruction")!;
    this._domInstructionWheel = this._domInstruction.querySelector("#grip-instruction-wheel")!;
    this._domInstructionWheelCircle = this._domInstructionWheel.querySelector(
      "#grip-instruction-wheel-circle"
    )!;
    this._domInstructionIcon = this._domInstruction.querySelector("#grip-instruction-icon")!;

    const onDown = (ev: unknown) => {
      if (input.hasThroughElem(this._domZoomBoxInner, "down")) {
        (ev as { preventDefault?: () => void })?.preventDefault?.();
        if (this._isDraggable) this._isDragging = true;
      }
    };
    input.onDowned.add(onDown);
    this._downUnsub = () => input.onDowned.remove(onDown);
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    this._domZoomBox.style.transform = "translateZ(0)";
    const boxRect = this._domZoomBox.getBoundingClientRect();
    const innerRect = this._domInner.getBoundingClientRect();
    this._zoomBoxWidth = boxRect.width;
    this._zoomBoxHeight = boxRect.height;
    this._maxZoomBoxDragRange = Math.max(
      1,
      Math.min(properties.viewportWidth - this._zoomBoxWidth - properties.paddingX * 2, 200)
    );
    this._zoomBoxContentHeight = this._domZoomBoxContent.getBoundingClientRect().height;
    this._domZoomBoxContentBg.style.transformOrigin = `0 ${this._zoomBoxContentHeight + this._zoomBoxHeight}px`;

    resplitText(this._domTaglineSplit);
    resplitText(this._domTitleSplit);
    resplitText(this._domDescSplit);
    this._wheelWidth = this._domInstructionWheel.getBoundingClientRect().width;
    this._zoomBoxLocalOffsetX = boxRect.x - innerRect.x;
    this._zoomBoxLocalOffsetY = boxRect.y - innerRect.y;

    const imgRect = this._domZoomBoxImg.getBoundingClientRect();
    this._zoomBoxImgWidth = imgRect.width;
    this._zoomBoxImgHeight = imgRect.height;
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const s = scrollManager.getDomRange(this.domContainer).showScreenOffset;
    const inT = math.fit(s, 0.5, 1, 0, 1);
    const outT = math.fit(s, 2.5, 3, 0, 1);
    const visible = inT * (1 - outT) > 0;

    this.domContainer.style.visibility = visible ? "visible" : "hidden";
    this._isDraggable = inT > 0.6 && outT < 0.4;
    this._domZoomBoxInner.style.pointerEvents = this._isDraggable ? "auto" : "none";

    if (input.isDown) {
      if (this._isDragging) {
        this._zoomBoxTargetX += (input.deltaPixelXY.x / this._maxZoomBoxDragRange) * 2;
      }
    } else {
      this._isDragging = false;
      this._zoomBoxTargetX = 0;
    }

    if (visible) {
      if (this._isDragging && this._mouseIsInside) this._hasDragged = true;
      if (this._hasDragged) this._instructionDraggedTime += dt;

      const words = this._domTaglineSplit.words;
      for (let i = 0; i < words.length; i++) {
        const p = words.length > 1 ? i / (words.length - 1) : 0;
        const el = words[i] as HTMLElement;
        const y = math.fit(inT, p * 0.15, 0.45 + p * 0.15, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y}em, 0)`;
        el.style.opacity = String(math.fit(outT, p * 0.15, p * 0.15 + 0.4, 1, 0));
      }

      const chars = this._domTitleSplit.chars;
      for (let i = 0; i < chars.length; i++) {
        const p = chars.length > 1 ? i / (chars.length - 1) : 0;
        const el = chars[i] as HTMLElement;
        el.style.filter = mobile
          ? "none"
          : `blur(${math.fit(inT, 0.15 + p * 0.3, p * 0.3 + 0.7, 0.3, 0).toFixed(2)}em)`;
        el.style.opacity = String(
          math.fit(inT, p * 0.3, p * 0.3 + 0.6, 0, 1, ease.cubicOut) *
            math.fit(outT, p * 0.2, p * 0.2 + 0.8, 1, 0)
        );
      }

      const lines = this._domDescSplit.lines;
      for (let i = 0; i < lines.length; i++) {
        const p = lines.length > 1 ? i / (lines.length - 1) : 0;
        const el = lines[i] as HTMLElement;
        const y = math.fit(inT, 0.4 + p * 0.3, 0.7 + p * 0.3, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y * 1.2}em, 0)`;
        el.style.opacity = String(math.fit(outT, p * 0.3, p * 0.3 + 0.6, 1, 0));
      }

      this._domZoomBoxContentBg.style.width = `${math.fit(inT, 0.3, 0.6, 0, 100)}%`;
      this._domZoomBoxContentBg.style.opacity = String(math.fit(inT, 0, 0.05, 0, 1));
      this._domZoomBoxContent.style.opacity = String(math.fit(outT, 0, 1, 1, 0));
      this._domZoomBoxContentLabel.style.opacity = String(math.fit(inT, 0.6, 1, 0, 1));
      this._domCoeff.style.opacity = String(math.fit(inT, 0.6, 1, 0, 1));

      const instOp =
        math.fit(inT, 0.5, 1, 0, 1) *
        math.fit(outT, 0, 1, 1, 0) *
        math.fit(this._instructionDraggedTime, 0, 1, 1, 0);
      this._domInstruction.style.opacity = String(instOp);

      const wave = properties.time * 4;
      const dx = Math.cos(wave) * this._wheelWidth * 0.1;
      const dy = (1 - Math.cos(Math.abs(Math.cos(wave) * 0.2))) * this._wheelWidth * -0.2;
      this._domInstructionIcon.style.transform = `translate3d(${dx}px, ${dy}px, 0) translateX(-50%) rotate(${Math.cos(wave) * 4}deg)`;
      const wdx = Math.cos(wave + 0.1) * this._wheelWidth * 0.1;
      this._domInstructionWheelCircle.style.transform = `translate3d(${(wdx * 100) / Math.max(1, this._wheelWidth)}px, ${(dy * 100) / Math.max(1, this._wheelWidth)}%, 0)`;
    } else {
      this._hasDragged = false;
      this._instructionDraggedTime = 0;
    }

    this._zoomBoxX = math.mix(
      this._zoomBoxX,
      math.clamp(this._zoomBoxTargetX, -1, 1),
      input.isDown ? 1 : 1 - Math.exp(dt * -10)
    );
    const boxShiftX = (this._zoomBoxX * this._maxZoomBoxDragRange) / 2;
    const boxShiftY =
      (Math.pow(Math.abs(this._zoomBoxX), 4) * this._maxZoomBoxDragRange) /
      Math.max(1, properties.viewportHeight) *
      -40;
    this._domZoomBoxInner.style.transform = `translate3d(${boxShiftX}px, ${boxShiftY}px, 0)`;

    tableScene.animation = math.fit(s, -1, 0.5, tableScene.animation, 9);
    tableScene.animation = math.fit(s, 2, 3, tableScene.animation, 10);
    tableGripMicro.offsetX = this._zoomBoxX;

    const absX = this._zoomBoxLocalOffsetX + boxShiftX;
    const absY = this._zoomBoxLocalOffsetY + boxShiftY;
    tableGripMicro.rect.set(absX, absY, this._zoomBoxImgWidth, this._zoomBoxImgHeight);

    this._mouseOffsetTargetX = (input.mousePixelXY.x - absX) / Math.max(1, this._zoomBoxImgWidth) - 0.5;
    this._mouseOffsetTargetY = (input.mousePixelXY.y - absY) / Math.max(1, this._zoomBoxImgHeight) - 0.5;
    if (
      this._mouseOffsetTargetX < -0.5 ||
      this._mouseOffsetTargetX > 0.5 ||
      this._mouseOffsetTargetY < -0.5 ||
      this._mouseOffsetTargetY > 0.5
    ) {
      this._mouseOffsetTargetX = 0;
      this._mouseOffsetTargetY = 0;
      this._mouseIsInside = false;
    } else {
      this._mouseIsInside = true;
    }

    const k = 1 - Math.exp(dt * -10);
    this._mouseOffsetX = math.mix(this._mouseOffsetX, this._mouseOffsetTargetX, k);
    this._mouseOffsetY = math.mix(this._mouseOffsetY, this._mouseOffsetTargetY, k);
    tableGripMicro.mouseOffset.set(this._mouseOffsetX, -this._mouseOffsetY);
    tableGripMicro.mouseZoom = math.mix(tableGripMicro.mouseZoom, this._mouseIsInside ? 1.4 : 1, k);
    tableGripMicro.showRatio = math.fit(inT, 0.3, 1, 0, 1);
    tableGripMicro.hideRatio = outT;

    const coeffHash = math.hash(Math.floor(this._zoomBoxX * 1000 + 0.5));
    if (this._coeffRand !== coeffHash) {
      this._coeffRand = coeffHash;
      this._domCoeff.textContent = math.fit(coeffHash, 0, 1, 0.8, 0.93).toFixed(2);
    }

    if (visible) {
      this._accumulatedOffsetX += Math.abs(this._zoomBoxX - this._prevZoomBoxX);
      this._prevZoomBoxX = this._zoomBoxX;
      if (this._accumulatedOffsetX > 10) {
        tableGripMicroWaterBear.isActive = true;
      }
    } else {
      this._zoomBoxX = this._prevZoomBoxX = this._zoomBoxTargetX = this._accumulatedOffsetX = 0;
      tableGripMicroWaterBear.isActive = false;
    }
  }

  dispose() {
    this._downUnsub?.();
    this._downUnsub = null;
  }
}

export const gripSection = new GripSectionController();

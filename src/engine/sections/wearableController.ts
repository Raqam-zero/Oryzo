import { browser } from "../core/browser";
import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { settings } from "../core/settings";
import { handScene } from "../webgl/handScene";
import { tableScene } from "../webgl/tableScene";
import {
  WEARABLE_INNER_ROTATION,
  WEARABLE_INNER_SCALE,
  wearableFrame,
  wearableRise,
  wearableScene,
  wearableText,
} from "../webgl/wearableScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { siteFooter } from "../ui/siteFooter";

class RafVideo {
  video: HTMLVideoElement;
  desiredPlaying = false;
  fromStart = true;
  private _playInFlight: Promise<void> | null = null;
  private _pauseQueuedForPromise: Promise<void> | null = null;
  private _state: "paused" | "playing" | "pendingPlay";
  private _onPlaying: () => void;
  private _onPause: () => void;

  constructor(video: HTMLVideoElement) {
    this.video = video;
    this._state = video.paused ? "paused" : "playing";
    this._onPlaying = () => {
      this._state = "playing";
    };
    this._onPause = () => {
      this._state = "paused";
    };
    video.addEventListener("playing", this._onPlaying);
    video.addEventListener("pause", this._onPause);
    video.addEventListener("ended", this._onPause);
  }

  setPlaying(v: boolean) {
    this.desiredPlaying = !!v;
  }

  get state() {
    return this._state;
  }

  update() {
    const v = this.video;
    if (this._playInFlight) {
      this._state = "pendingPlay";
      if (!this.desiredPlaying && this._pauseQueuedForPromise !== this._playInFlight) {
        this._pauseQueuedForPromise = this._playInFlight;
        this._playInFlight.finally(() => {
          if (this._pauseQueuedForPromise === this._playInFlight) {
            this._pauseQueuedForPromise = null;
          }
          this._playInFlight = null;
          if (!this.desiredPlaying && !v.paused) v.pause();
          this._state = v.paused ? "paused" : "playing";
        });
      }
      return;
    }

    if (this.desiredPlaying) {
      if (v.paused) {
        if (this.fromStart && v.readyState >= 1) {
          try {
            v.currentTime = 0;
          } catch {
            // ignore
          }
        }
        if (this.fromStart && v.readyState < 1) {
          this._state = "paused";
          return;
        }
        const p = v.play();
        if (p && typeof p.then === "function") {
          this._playInFlight = p;
          this._state = "pendingPlay";
          p.then(() => {
            this._playInFlight = null;
            this._state = "playing";
          }).catch(() => {
            this._playInFlight = null;
            this._state = v.paused ? "paused" : "playing";
          });
        }
      } else {
        this._state = "playing";
      }
    } else if (!v.paused) {
      v.pause();
      this._state = "paused";
    }
  }

  destroy() {
    this.video.removeEventListener("playing", this._onPlaying);
    this.video.removeEventListener("pause", this._onPause);
    this.video.removeEventListener("ended", this._onPause);
  }
}

class WearableMagazineController {
  showRatio = 0;
  hideRatio = 0;
  pulseRatio = 0;
  frameX = 0;
  frameY = 0;

  private _domContainer!: HTMLElement;
  private _domTitle!: HTMLElement;
  private _domIssue!: HTMLElement;
  private _domIdea!: HTMLElement;
  private _domIdeaNumMove!: HTMLElement;
  private _domLeftTextList!: NodeListOf<HTMLElement>;
  private _domRightTextList!: NodeListOf<HTMLElement>;
  private _domNum!: HTMLElement;
  private _domBarcode!: HTMLElement;
  private _pxSize = 1;

  preInit(rootEl: HTMLElement) {
    this._domContainer = rootEl.querySelector("#wearable-magazine")!;
    this._domTitle = this._domContainer.querySelector("#wearable-magazine-title")!;
    this._domIssue = this._domContainer.querySelector("#wearable-magazine-issue")!;
    this._domIdea = this._domContainer.querySelector("#wearable-magazine-idea")!;
    this._domIdeaNumMove = this._domIdea.querySelector(
      "#wearable-magazine-idea-num-inner > span:nth-child(3)"
    )!;
    this._domLeftTextList = this._domContainer.querySelectorAll(
      "#wearable-magazine-main-title-1,#wearable-magazine-main-title-2,#wearable-magazine-main-desc span"
    );
    this._domRightTextList = this._domContainer.querySelectorAll(
      "#wearable-magazine-corner-title,#wearable-magazine-corner-desc span"
    );
    this._domNum = this._domContainer.querySelector("#wearable-magazine-num")!;
    this._domBarcode = this._domContainer.querySelector("#wearable-magazine-barcode")!;
  }

  init() {}

  resize() {
    this._pxSize =
      parseFloat(window.getComputedStyle(this._domContainer).getPropertyValue("font-size")) / 16;
  }

  update(dt: number) {
    const visible = this.showRatio > 0 && this.hideRatio < 1;
    const magRange = scrollManager.getDomRange(this._domContainer);
    const titleRange = scrollManager.getDomRange(this._domTitle);
    wearableRise.isActive = visible;

    if (!visible) {
      this.pulseRatio = 0;
      return;
    }

    const activePulse = this.showRatio > 0.8 && this.hideRatio < 0.7;
    const hideCurve = math.fit(this.hideRatio, 0.5, 1, 0, 1);
    if (!activePulse && this.pulseRatio === 1) this.pulseRatio = 0;
    if (this.pulseRatio > 0 || activePulse) {
      this.pulseRatio = Math.min(1, this.pulseRatio + dt);
    }

    wearableRise.rect.set(
      this.frameX + titleRange.screenX - magRange.screenX,
      this.frameY + titleRange.screenY - magRange.screenY,
      titleRange.width,
      titleRange.height
    );
    wearableRise.colorPassRect.set(this.frameX, this.frameY, magRange.width, magRange.height);
    wearableRise.showRatio = this.showRatio;
    wearableRise.hideRatio = this.hideRatio;
    wearableRise.pulseRatio = this.pulseRatio;

    for (let i = 0; i < this._domLeftTextList.length; i++) {
      const p = this._domLeftTextList.length > 1 ? i / (this._domLeftTextList.length - 1) : 0;
      const t = math.fit(hideCurve, p * 0.2, 0.8 + p * 0.2, 0, 1);
      const el = this._domLeftTextList[i];
      el.style.transform = `translate3d(${math.fit(t, 0, 1, 0, -260 * this._pxSize, ease.cubicIn)}px,0,0)`;
      el.style.opacity = String(math.fit(t, 0.5, 1, 1, 0));
    }

    for (let i = 0; i < this._domRightTextList.length; i++) {
      const p = this._domRightTextList.length > 1 ? i / (this._domRightTextList.length - 1) : 0;
      const t = math.fit(hideCurve, p * 0.2, 0.8 + p * 0.2, 0, 1);
      const el = this._domRightTextList[i];
      el.style.transform = `translate3d(${math.fit(t, 0, 1, 0, 260 * this._pxSize, ease.cubicIn)}px,0,0)`;
      el.style.opacity = String(math.fit(t, 0.5, 1, 1, 0));
    }

    let t = math.fit(hideCurve, 0, 0.75, 0, 1);
    this._domIssue.style.transform = `translate3d(${math.fit(t, 0, 1, 0, 40 * this._pxSize)}px,0,0)`;
    this._domIssue.style.opacity = String(math.fit(t, 0.5, 1, 1, 0));

    t = math.fit(hideCurve, 0.1, 0.85, 0, 1);
    this._domIdea.style.transform = `translate3d(${math.fit(t, 0, 1, 0, 40 * this._pxSize)}px,0,0)`;
    this._domIdea.style.opacity = String(math.fit(t, 0.5, 1, 1, 0));

    t = math.fit(this.hideRatio, 0.25, 0.75, 0, 1);
    this._domIdeaNumMove.style.transform = `translate3d(0,${math.fit(t, 0, 1, 0, -300, ease.cubicIn)}%,0)`;

    t = math.fit(hideCurve, 0, 0.75, 0, 1);
    this._domNum.style.transform = `scale(${math.fit(t, 0, 1, 1, 0.1, ease.backIn)})`;
    this._domNum.style.opacity = String(math.fit(t, 0.5, 1, 1, 0));

    t = math.fit(this.hideRatio, 0.25, 0.75, 0, 1);
    this._domBarcode.style.transform = `scaleY(${math.fit(t, 0, 1, 1, 0, ease.backIn)})`;
  }
}

export const wearableMagazine = new WearableMagazineController();

class WearableGalleryItem {
  index: number;
  domItem: HTMLElement;
  domItemInner: HTMLElement;
  domLeftThumb: HTMLElement;
  domLeftThumbImg: HTMLImageElement | null = null;
  domRightThumb: HTMLElement;
  domRightThumbImg: HTMLImageElement | null = null;
  domWarning: HTMLElement | null = null;
  domBikiniOverlay: HTMLElement | null = null;
  domBikiniSendBtn: HTMLElement | null = null;
  rafVideo: RafVideo | null = null;

  isLoaded = false;
  isAdded = false;
  id: string;
  type: string;
  fullFile: string;
  thumbFile: string;
  showRatio = 0;
  hideRatio = 0;
  animation = 0;

  private _galleryLength: () => number;
  private _onBikiniClick?: () => void;

  constructor(
    index: number,
    el: HTMLElement,
    leftThumbsContainer: HTMLElement,
    rightThumbsContainer: HTMLElement,
    galleryLength: () => number
  ) {
    this.index = index;
    this.domItem = el;
    this.domItemInner = el.querySelector(".wearable-gallery-item-inner")!;
    this.id = el.dataset.id ?? "";
    this.type = el.dataset.type ?? "";
    this._galleryLength = galleryLength;

    const file = el.dataset.file ?? "";
    this.fullFile = `${settings.IMAGE_PATH}wearable-gallery/${file}`;
    this.thumbFile = `${settings.IMAGE_PATH}wearable-gallery/thumbs/${file}`;

    this.domLeftThumb = document.createElement("div");
    this.domLeftThumb.className = "wearable-gallery-thumb-item";
    leftThumbsContainer.appendChild(this.domLeftThumb);

    this.domRightThumb = document.createElement("div");
    this.domRightThumb.className = "wearable-gallery-thumb-item";
    rightThumbsContainer.appendChild(this.domRightThumb);

    if (this.id === "yoga") {
      this.domWarning = el.querySelector("#wearable-gallery-warning");
    } else if (this.id === "bikini") {
      this.domBikiniOverlay = el.querySelector("#wearable-gallery-bikini-overlay");
      this.domBikiniSendBtn = el.querySelector(".btn");
      if (this.domBikiniSendBtn) {
        this._onBikiniClick = () => this._setBikini(true);
        this.domBikiniSendBtn.addEventListener("click", this._onBikiniClick);
      }
    }
  }

  private _setBikini(active: boolean) {
    this.isAdded = active;
    this.domItem.classList.toggle("is-added", active);
  }

  private _addImage(src: string, parent: HTMLElement, mobileVariant = false) {
    const img = new Image();
    img.src = mobileVariant && browser.isMobile ? properties.getMobileUrl(src) : src;
    parent.appendChild(img);
    return img;
  }

  private _addVideo(src: string, parent: HTMLElement) {
    const vid = document.createElement("video");
    vid.muted = true;
    vid.playsInline = true;
    vid.setAttribute("playsinline", "");
    vid.loop = true;
    vid.src = src.replace(".webp", ".mp4");
    parent.appendChild(vid);
    this.rafVideo = new RafVideo(vid);
  }

  load() {
    if (this.isLoaded) return;
    this.isLoaded = true;

    if (this.type !== "intro") {
      if (this.type === "video") {
        this._addVideo(this.fullFile, this.domItemInner);
      } else if (this.type !== "outro") {
        this._addImage(this.fullFile, this.domItemInner, true);
      }
    }

    if (this.id === "bikini" && this.domBikiniOverlay) {
      this._addImage(this.fullFile.replace("bikini", "bikini_on"), this.domBikiniOverlay, true);
      this.thumbFile = this.thumbFile.replace("bikini", "bikini_on");
    }

    if (!browser.isMobile) {
      this.domLeftThumbImg = this._addImage(this.thumbFile, this.domLeftThumb);
      this.domRightThumbImg = this._addImage(this.thumbFile, this.domRightThumb);
    }
  }

  update(dt: number, _offsetIndex: number, rawOffsetIndex: number) {
    const visible = this.showRatio > 0 && this.hideRatio < 1;
    if (this.type === "video" && this.rafVideo) {
      this.rafVideo.setPlaying(visible);
      this.rafVideo.update();
    }

    if (visible) {
      if (this.id === "yoga" && this.domWarning) {
        this.animation = Math.min(2.5, this.animation + dt);
        this.domWarning.style.transform = `translate3d(0, ${math.fit(this.animation, 1, 2, 125, 0, ease.expoOut)}%, 0)`;
      }
      const rotProgress =
        this.showRatio - 1 + (this.index < this._galleryLength() - 1 ? this.hideRatio : 0);
      this.domItemInner.style.transform = `rotate(${rotProgress * WEARABLE_INNER_ROTATION}rad) scale(${1 + Math.abs(rotProgress) * (WEARABLE_INNER_SCALE - 1)})`;
    } else {
      this.animation = 0;
    }

    if (this.id === "outro") {
      const magHide = math.fit(rawOffsetIndex, 0, 3.2, 0, 1);
      wearableMagazine.showRatio = this.showRatio;
      wearableMagazine.hideRatio = magHide;
    }

    if (this.id === "bikini" && this.isAdded && !visible) {
      this._setBikini(false);
    }

    this.domItem.style.visibility = visible ? "visible" : "hidden";
  }

  dispose() {
    this.rafVideo?.destroy();
    this.rafVideo = null;
    if (this.type !== "intro" && this.type !== "outro") {
      if (this.type === "video") {
        this.domItemInner.querySelector("video")?.remove();
      } else {
        this.domItemInner.querySelector("img")?.remove();
      }
    }
    if (this.id === "bikini" && this.domBikiniOverlay) {
      this.domBikiniOverlay.querySelectorAll("img").forEach((img) => img.remove());
    }
    this.isLoaded = false;
    if (this.domBikiniSendBtn && this._onBikiniClick) {
      this.domBikiniSendBtn.removeEventListener("click", this._onBikiniClick);
    }
    this.domLeftThumb.remove();
    this.domRightThumb.remove();
  }
}

class WearableGalleryController {
  domContainer!: HTMLElement;
  domMoveContainer!: HTMLElement;
  domLeftThumbsContainer!: HTMLElement;
  domRightThumbsContainer!: HTMLElement;
  domLeftThumbsMoveContainer!: HTMLElement;
  domRightThumbsMoveContainer!: HTMLElement;
  itemList: WearableGalleryItem[] = [];
  itemWidth = 0;
  itemHeight = 0;
  thumbItemWidth = 0;
  thumbItemHeight = 0;
  thumbItemGap = 0;
  rawIndex = 0;
  index = 0;
  showRatio = 0;
  hideRatio = 0;
  offsetX = 0;

  preInit(rootEl: HTMLElement) {
    this.itemList = [];
    this.domContainer = rootEl.querySelector("#wearable-gallery-wrapper")!;
    this.domMoveContainer = rootEl.querySelector("#wearable-gallery-move-container")!;
    this.domLeftThumbsContainer = rootEl.querySelector(".wearable-gallery-thumbs-wrapper.is-left")!;
    this.domRightThumbsContainer = rootEl.querySelector(".wearable-gallery-thumbs-wrapper.is-right")!;
    this.domLeftThumbsMoveContainer = this.domLeftThumbsContainer.querySelector(
      ".wearable-gallery-thumbs-move-container"
    )!;
    this.domRightThumbsMoveContainer = this.domRightThumbsContainer.querySelector(
      ".wearable-gallery-thumbs-move-container"
    )!;

    const items = this.domMoveContainer.querySelectorAll<HTMLElement>(".wearable-gallery-item");
    for (let i = 0; i < items.length; i++) {
      this.itemList.push(
        new WearableGalleryItem(
          i,
          items[i],
          this.domLeftThumbsMoveContainer,
          this.domRightThumbsMoveContainer,
          () => this.itemList.length
        )
      );
    }
  }

  init() {}

  start() {
    for (let i = 0; i < this.itemList.length; i++) {
      this.itemList[i].load();
    }
  }

  resize() {
    const r = this.domContainer.getBoundingClientRect();
    this.itemWidth = r.width;
    this.itemHeight = r.height;
    if (this.itemList.length >= 2) {
      const t0 = this.itemList[0].domLeftThumb.getBoundingClientRect();
      const t1 = this.itemList[1].domLeftThumb.getBoundingClientRect();
      this.thumbItemWidth = t0.width;
      this.thumbItemHeight = t0.height;
      this.thumbItemGap = t1.left - t0.right;
    }
  }

  update(dt: number) {
    const count = this.itemList.length;
    const idx = this.index;
    const clampedIdx = math.clamp(idx, 0, count - 1);
    const offset = (this.offsetX = clampedIdx * this.itemWidth);
    this.domMoveContainer.style.transform = `translate3d(-${offset}px, 0, 0)`;

    const thumbOffset = clampedIdx * (this.thumbItemWidth + this.thumbItemGap);
    this.domLeftThumbsMoveContainer.style.transform = `translate3d(-${thumbOffset}px, -50%, 0)`;
    this.domRightThumbsMoveContainer.style.transform = `translate3d(-${thumbOffset}px, -50%, 0)`;

    const thumbOpacity = math.fit(idx, -3, -2, 0, 1) * math.fit(idx, count, count + 1, 1, 0);
    this.domLeftThumbsContainer.style.opacity = String(thumbOpacity);
    this.domRightThumbsContainer.style.opacity = String(thumbOpacity);

    const show = (this.showRatio = math.saturate(this.showRatio + (idx > -2 ? 1 : -1) * dt));
    const hide = (this.hideRatio = math.saturate(
      this.hideRatio + (idx < count - 0.75 ? -1 : 1) * dt
    ));
    this.domContainer.style.visibility = idx > 0 && idx - (count + 2.2) < 0 ? "visible" : "hidden";

    if (!properties.hasInitialized) return;

    if (!browser.isMobile && thumbOpacity) {
      for (let i = 0; i < count - 1; i++) {
        const p = count > 2 ? i / (count - 2) : 0;
        const leftImg = this.itemList[i].domLeftThumbImg;
        const rightImg = this.itemList[i + 1].domRightThumbImg;
        if (leftImg) {
          const v = math.fit(hide, p * 0.2, 0.8 + p * 0.2, 0, 1, ease.cubicInOut);
          leftImg.style.transform = `translate3d(${(-v * properties.viewportWidth) / 2}px, 0, 0)`;
        }
        if (rightImg) {
          const v = math.fit(show, p * 0.2, 0.8 + p * 0.2, 1, 0, ease.cubicInOut);
          rightImg.style.transform = `translate3d(${(v * properties.viewportWidth) / 2}px, 0, 0)`;
        }
      }
    }

    for (let i = 0; i < count; i++) {
      const item = this.itemList[i];
      const isLast = i === count - 1;
      item.showRatio = math.fit(idx, i - 1, i, 0, 1);
      item.hideRatio = math.fit(idx, i + (isLast ? 2.2 : 0), i + 1 + (isLast ? 2.2 : 0), 0, 1);
      item.update(dt, idx - i, this.rawIndex - i);
    }
  }

  dispose() {
    for (const item of this.itemList) item.dispose();
    this.itemList.length = 0;
  }
}

export const wearableGallery = new WearableGalleryController();

const GAP_SIZE = 6;
const BORDER_SIZE = 1;
const SMALL_LINE_SIZE = 10;
const SMALL_LINE_OFFSET = 8;
const LINE_DASH = [3, 3];

class WearableSectionCanvasController {
  showRatio = 0;
  hideRatio = 0;
  scaleRatio = 0;
  scaleRatio2 = 0;

  private _domContainer!: HTMLElement;
  private _domContainerSmall!: HTMLElement;
  private _canvas!: HTMLCanvasElement;
  private _ctx!: CanvasRenderingContext2D;
  private _containerWidth = 0;
  private _containerHeight = 0;
  private _containerInnerWidth = 0;
  private _containerInnerHeight = 0;
  private _canvasWidth = 0;
  private _canvasHeight = 0;
  private _innerBorderWidth = 0;
  private _innerBorderHeight = 0;
  private _outerBorderWidth = 0;
  private _outerBorderHeight = 0;
  private _prevShowRatio = Infinity;
  private _prevHideRatio = Infinity;
  private _prevScaleRatio = 0;
  private _prevScaleRatio2 = 0;

  preInit(rootEl: HTMLElement) {
    this._domContainer = rootEl.querySelector("#wearable-main")!;
    this._domContainerSmall = rootEl.querySelector("#wearable-main-small")!;
    this._canvas = rootEl.querySelector<HTMLCanvasElement>("#wearable-main-canvas")!;
    this._ctx = this._canvas.getContext("2d")!;
  }

  init() {}

  resize() {
    const outer = this._domContainer.getBoundingClientRect();
    const inner = this._domContainerSmall.getBoundingClientRect();
    this._containerWidth = outer.width;
    this._containerHeight = outer.height;
    this._containerInnerWidth = inner.width;
    this._containerInnerHeight = inner.height;

    const dpr = settings.DPR_RAW;
    this._canvasWidth = this._containerWidth + (BORDER_SIZE + GAP_SIZE) * 2;
    this._canvasHeight = this._containerHeight + (BORDER_SIZE + GAP_SIZE) * 2;
    this._canvas.width = Math.ceil(this._canvasWidth * dpr);
    this._canvas.height = Math.ceil(this._canvasHeight * dpr);
    this._canvas.style.width = `${this._canvasWidth}px`;
    this._canvas.style.height = `${this._canvasHeight}px`;

    this._outerBorderWidth = this._containerWidth + (BORDER_SIZE / 2 + GAP_SIZE) * 2;
    this._outerBorderHeight = this._containerHeight + (BORDER_SIZE / 2 + GAP_SIZE) * 2;
    this._innerBorderWidth = this._containerInnerWidth + (BORDER_SIZE / 2 + GAP_SIZE) * 2;
    this._innerBorderHeight = this._containerInnerHeight + (BORDER_SIZE / 2 + GAP_SIZE) * 2;

    this._prevShowRatio = Infinity;
    this._prevHideRatio = Infinity;
  }

  update() {
    const t = this.showRatio;
    const h = this.hideRatio;
    const s1 = this.scaleRatio;
    const s2 = this.scaleRatio2;
    const visible = t > 0 && h < 1;

    this._canvas.style.visibility = visible ? "visible" : "hidden";
    if (
      t !== this._prevShowRatio ||
      h !== this._prevHideRatio ||
      s1 !== this._prevScaleRatio ||
      s2 !== this._prevScaleRatio2
    ) {
      this._canvas.style.opacity = "1";
      if (!visible) return;

      const dpr = settings.DPR_RAW;
      const ctx = this._ctx;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, this._canvasWidth + 1, this._canvasHeight + 1);
      ctx.lineWidth = 1;
      ctx.translate(this._canvasWidth / 2, this._canvasHeight / 2);
      ctx.strokeStyle = "#ffedd7";
      ctx.fillStyle = "#ffedd7";

      const curW = math.mix(this._containerInnerWidth, this._containerWidth, s2);
      const curH = math.mix(this._containerInnerHeight, this._containerHeight, s2);
      const borderW = math.mix(this._innerBorderWidth, this._outerBorderWidth, s1);
      const borderH = math.mix(this._innerBorderHeight, this._outerBorderHeight, s1);

      const dotR = math.fit(t * (1 - h), 0, 1, 0, SMALL_LINE_SIZE / 2, ease.backOut);
      ctx.beginPath();
      ctx.arc(
        curW / 2 - SMALL_LINE_OFFSET - SMALL_LINE_SIZE / 2,
        -curH / 2 + SMALL_LINE_OFFSET + SMALL_LINE_SIZE / 2,
        dotR,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.closePath();

      ctx.save();
      ctx.globalAlpha = math.fit(s1, 0.5, 1, 1, 0);
      ctx.beginPath();
      const tickOffset = s2 * SMALL_LINE_SIZE;
      const tickLen = math.fit(t * (1 - h), 0.6, 1, 0, SMALL_LINE_SIZE);
      for (let i = 0; i < 4; i++) {
        const edge = this._containerInnerWidth / 2 - SMALL_LINE_OFFSET - tickOffset;
        ctx.moveTo(edge - tickLen, 0);
        ctx.lineTo(edge, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.stroke();
      ctx.restore();

      ctx.setLineDash(LINE_DASH);
      const boxProgress = math.fit(t * (1 - h), 0.5, 1, 0, 1);
      if (boxProgress > 0) {
        ctx.globalAlpha = boxProgress;
        ctx.beginPath();
        ctx.moveTo(-borderW / 2, -borderH / 2);
        ctx.lineTo(math.mix(-borderW / 2, borderW / 2, boxProgress), -borderH / 2);
        ctx.moveTo(borderW / 2, -borderH / 2);
        ctx.lineTo(borderW / 2, math.mix(-borderH / 2, borderH / 2, boxProgress));
        ctx.moveTo(borderW / 2, borderH / 2);
        ctx.lineTo(math.mix(borderW / 2, -borderW / 2, boxProgress), borderH / 2);
        ctx.moveTo(-borderW / 2, borderH / 2);
        ctx.lineTo(-borderW / 2, math.mix(borderH / 2, -borderH / 2, boxProgress));
        ctx.stroke();
      }

      ctx.save();
      ctx.globalAlpha = math.fit(s1, 0.1, 1, 0.3, 0);
      ctx.beginPath();
      const rRing = math.fit(t, 0.5, 1, (curW / 2 - BORDER_SIZE / 2) * 0.75, curW / 2 - BORDER_SIZE / 2);
      const arcSweep = math.fit(t, 0, 0.5, 0, 1);
      ctx.moveTo(rRing, 0);
      ctx.arc(0, 0, rRing, 0, Math.PI * arcSweep);
      ctx.moveTo(-rRing, 0);
      ctx.arc(0, 0, rRing, Math.PI, Math.PI * (1 + arcSweep));
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      this._prevShowRatio = t;
      this._prevHideRatio = h;
      this._prevScaleRatio = s1;
      this._prevScaleRatio2 = s2;
    }
  }
}

export const wearableSectionCanvas = new WearableSectionCanvasController();

class WearableSectionController extends Section {
  private _domInner!: HTMLElement;
  private _domCopyDecs!: HTMLElement;
  private _domCopyTitleWrapper!: HTMLElement;
  private _domCopyTitle1!: HTMLElement;
  private _domCopyTitle1Split!: SplitText;
  private _domCopyTitle2!: HTMLElement;
  private _domMain!: HTMLElement;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "wearable");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domCopyDecs = c.querySelector("#wearable-title-2-dummy")!;
    this._domCopyTitleWrapper = c.querySelector("#wearable-title")!;
    this._domCopyTitle1 = c.querySelector("#wearable-title span:first-child")!;
    this._domCopyTitle1Split = SplitText.create(this._domCopyTitle1, {
      type: "chars",
      autoSplit: false,
      mask: "chars",
    });
    this._domCopyTitle2 = c.querySelector("#wearable-title span:last-child")!;
    this._domMain = c.querySelector("#wearable-main")!;

    wearableSectionCanvas.preInit(rootEl);
    wearableGallery.preInit(rootEl);
    wearableMagazine.preInit(rootEl);
  }

  override init() {
    super.init();
    wearableSectionCanvas.init();
    wearableGallery.init();
    wearableMagazine.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    resplitText(this._domCopyTitle1Split);
    wearableSectionCanvas.resize();
    wearableGallery.resize();
    wearableMagazine.resize();
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const containerRange = scrollManager.getDomRange(this.domContainer);
    const s = containerRange.showScreenOffset;
    const active = containerRange.isActive;
    const showIn = math.fit(s, 0.5, 1, 0, 1);
    const hideOut = math.fit(s, 12.25, 13.25, 0, 1);

    this.domContainer.style.visibility = showIn > 0 && hideOut < 1 ? "visible" : "hidden";

    tableScene.animation = math.fit(s, 10.0, 10.75, 0, 1);
    tableScene.animation = math.fit(s, 10.75, 11.75, tableScene.animation, 2);
    tableScene.animation = math.fit(s, 11.75, 13.25, tableScene.animation, 3);

    const innerRange = scrollManager.getDomRange(this._domInner);
    const dummyRange = scrollManager.getDomRange(this._domCopyDecs);
    const titleRange = scrollManager.getDomRange(this._domCopyTitleWrapper);
    const title2Range = scrollManager.getDomRange(this._domCopyTitle2);
    const mainRange = scrollManager.getDomRange(this._domMain);

    wearableGallery.rawIndex = math.unClampedFit(s, 5.5, 10.75, 0, 7);
    wearableGallery.index =
      Math.floor(wearableGallery.rawIndex) +
      math.fit(wearableGallery.rawIndex % 1, 0.1, 0.9, 0, 1, ease.sineInOut);
    wearableGallery.update(dt);

    const mainW = mainRange.width;
    const mainH = mainRange.height;
    const galleryShiftX = -Math.max(0, wearableGallery.index) * mainW;
    const mainScreenY = mainRange.screenY - innerRange.screenY;
    const mainScreenX = mainRange.screenX;
    const viewOffsetY = (mainScreenY + mainH / 2 - properties.viewportHeight / 2) / properties.viewportHeight;

    if (active) {
      const shrink = math.fit(s, 3.25, 4.75, 0, 1);
      const wrapperBottom = titleRange.screenY + titleRange.height - innerRange.screenY;
      const targetBottom =
        properties.viewportHeight / 2 - wearableGallery.thumbItemHeight / 2 - title2Range.height / 6;
      const topTargetY = math.fit(shrink, 0, 1, 0, -Math.max(0, wrapperBottom - targetBottom));

      let centerY =
        innerRange.height / 2 - (titleRange.screenY - innerRange.screenY) - title2Range.height / 2;
      let moveT = math.fit(s, 1, 1.75, 0, 1);
      let title1Y = 0;

      if (mobile) {
        moveT = math.fit(s, 1.75, 2.25, 0, 1);
        centerY += viewOffsetY * properties.viewportHeight - mainW / 2 - properties.viewportWidth * 0.06;
        title1Y = math.fit(s, 2.5, 3, centerY, topTargetY, ease.cubicInOut);
      } else {
        title1Y = math.fit(moveT, 0, 1, centerY, topTargetY, ease.cubicInOut);
      }

      const chars = this._domCopyTitle1Split.chars;
      for (let i = 0; i < chars.length; i++) {
        const p = chars.length > 1 ? i / (chars.length - 1) : 0;
        const y = math.fit(s, 0.5 + p * 0.1, p * 0.1 + 0.9, 1.5, 0, ease.expoOut);
        (chars[i] as HTMLElement).style.transform = `translate3d(0,${y}em, 0)`;
      }

      const out1 = math.fit(hideOut, 0, 0.85, 0, 1);
      const out2 = math.fit(hideOut, 0.15, 1, 0, 1);
      this._domCopyTitle1.style.transform = `translate3d(0, ${title1Y}px, 0)`;
      this._domCopyTitle2.style.opacity = String(
        math.fit(s, 3.25, 4.75, 0, mobile ? 1 : 0) * (1 - out2)
      );
      this._domCopyTitle1.style.opacity = String(1 - out1);

      const textAspect = wearableText.size.x / Math.max(0.0001, wearableText.size.y);
      const pad = title2Range.height * 0.03;
      const toW = title2Range.width - pad * 2;
      const toH = toW / textAspect;
      let slideX = math.fit(s, 1, 2, properties.viewportWidth, 0, mobile ? ease.cubicOut : ease.linear);
      let fromY = dummyRange.screenY - innerRange.screenY;
      const toY = title2Range.screenY - innerRange.screenY + topTargetY;

      if (mobile) {
        fromY = (0.55 + viewOffsetY) * properties.viewportHeight + mainW / 2;
        slideX += math.fit(s, 2, 3, 0, -properties.viewportWidth, ease.cubicIn);
      }

      wearableText.rectFrom.set(dummyRange.screenX + slideX, fromY, dummyRange.width, dummyRange.height);
      wearableText.rectTo.set(title2Range.screenX + slideX + pad, toY, toW + 1, toH + 1);
      wearableText.shrinkRatio = shrink;
      wearableText.opacity = 1 - out2;
      if (mobile) wearableText.rectTo.copy(wearableText.rectFrom);

      const scrollOp = showIn * (1 - hideOut);
      if (mobile) {
        siteFooter.setScroll("right", 0, scrollOp);
      } else {
        siteFooter.setScroll("center", 0, scrollOp);
      }
    }

    const totalItems = wearableGallery.itemList.length;
    if (wearableGallery.index > totalItems - 2) {
      const clampedLeft = math.clamp(mainW * (totalItems - 1) - wearableGallery.offsetX, 0, mainW);
      const topY = mainRange.screenY - innerRange.screenY;
      const botY = mainRange.screenY + mainH - innerRange.screenY;
      const leftX = clampedLeft + mainRange.screenX;
      const rightX = mainRange.screenX + mainW;
      tableScene.fromViewOffsetX = (leftX + mainW / 2) / properties.viewportWidth - 0.5;
      tableScene.fromViewOffsetY = viewOffsetY;
      tableScene.clipScissor.set((leftX + rightX) / 2, (topY + botY) / 2, rightX - leftX, mainH);
      wearableMagazine.frameX = leftX;
      wearableMagazine.frameY = mainScreenY;
    }

    let wAnim = math.fit(s, 0.5, 1.5, 0, 1);
    wAnim = math.fit(s, 1.5, 3, wAnim, 2);
    wAnim = math.fit(s, 3, 5.25, wAnim, 3);
    wAnim = math.fit(wearableGallery.index, 0, 1, wAnim, 4);
    wAnim = math.fit(wearableGallery.index - totalItems + 1, -1, 0, wAnim, 5);
    wAnim = math.fit(wearableGallery.index - totalItems + 1, 0, 3.2, wAnim, 6);
    wearableScene.animation = wAnim;

    if (wAnim > 2 && wAnim < 4) {
      wearableScene.clipScissor.set(
        mainScreenX,
        properties.viewportHeight - (mainScreenY + mainH),
        mainW + galleryShiftX,
        mainH
      );
      wearableFrame.rect.set(mainScreenX + galleryShiftX, mainScreenY, mainW, mainH);
    }

    handScene.viewOffsetY = viewOffsetY;
    wearableScene.frameZoom = mainH / (properties.viewportHeight * 0.8);

    wearableSectionCanvas.showRatio = math.fit(s, 0, 1, 0, 1);
    wearableSectionCanvas.hideRatio = hideOut;
    wearableSectionCanvas.scaleRatio = math.fit(s, 2.2, 3.4, 0, 1, ease.cubicInOut);
    wearableSectionCanvas.scaleRatio2 = math.fit(s, 2.3, 3.5, 0, 1, ease.cubicInOut);
    wearableSectionCanvas.update();
    wearableMagazine.update(dt);
  }

  dispose() {
    wearableGallery.dispose();
  }
}

export const wearableSection = new WearableSectionController();

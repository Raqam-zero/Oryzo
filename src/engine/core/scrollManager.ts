import { ease } from "./ease";
import { input } from "./input";
import { math } from "./math";
import { properties } from "./properties";

let uuidSeed = 1;
const elementUuidMap = new WeakMap<Element, number>();
function getElemUuid(el: Element): number {
  let id = elementUuidMap.get(el);
  if (!id) {
    id = uuidSeed++;
    elementUuidMap.set(el, id);
  }
  return id;
}

export class ScrollDomRange {
  refDomFrom: Element;
  refDomTo: Element;
  isVertical: boolean;
  needsUpdate = true;
  forcedUpdate = true;
  screenX = 0;
  screenY = 0;
  ratio = 0;
  screenRatio = 0;
  isActive = false;
  private _left = 0;
  private _right = 0;
  private _top = 0;
  private _bottom = 0;
  left = 0;
  right = 0;
  top = 0;
  bottom = 0;
  width = 0;
  height = 0;
  showScreenOffset = 0;
  hideScreenOffset = 0;
  viewSize = 0;

  constructor(ref: Element | [Element, Element], isVertical = true) {
    const isArr = Array.isArray(ref);
    this.refDomFrom = isArr ? ref[0] : ref;
    this.refDomTo = isArr ? ref[1] : ref;
    this.isVertical = isVertical;
  }

  update(scrollPx: number, viewSizePx: number, extraOffset: number, force = false) {
    if (force || this.needsUpdate) {
      const fromRect = this.refDomFrom.getBoundingClientRect();
      const toRect =
        this.refDomFrom === this.refDomTo ? fromRect : this.refDomTo.getBoundingClientRect();
      this.needsUpdate = false;
      this._left = fromRect.left;
      this._right = toRect.right;
      this._top = fromRect.top;
      this._bottom = toRect.bottom;
      this.width = toRect.right - fromRect.left;
      this.height = toRect.bottom - fromRect.top;
      this.forcedUpdate = false;
      if (this.isVertical) {
        this._top += scrollPx;
        this._bottom += scrollPx;
      } else {
        this._left += scrollPx;
        this._right += scrollPx;
      }
    }

    this.left = this._left;
    this.right = this._right;
    this.top = this._top;
    this.bottom = this._bottom;

    if (this.isVertical) {
      this.top += extraOffset;
      this.bottom += extraOffset;
    } else {
      this.left += extraOffset;
      this.right += extraOffset;
    }

    this.screenX = this.left;
    this.screenY = this.top;

    let pos: number;
    if (this.isVertical) {
      pos = this.screenY -= scrollPx;
    } else {
      pos = this.screenX -= scrollPx;
    }

    const size = this.isVertical ? this.height : this.width;
    this.viewSize = size / viewSizePx;
    this.ratio = Math.min(0, math.unClampedFit(pos, viewSizePx, viewSizePx - size, -1, 0));
    this.ratio += Math.max(0, math.unClampedFit(pos, 0, -size, 0, 1));
    this.screenRatio = math.fit(pos, viewSizePx, -size, -1, 1);
    this.showScreenOffset = -(pos - viewSizePx) / viewSizePx;
    this.hideScreenOffset = -(pos + size) / viewSizePx;
    this.isActive = this.ratio >= -1 && this.ratio <= 1;
  }
}

interface DragSample {
  time: number;
  deltaTime: number;
  deltaPixel: number;
}

export class ScrollPane {
  lockOnDirection = true;
  isActive = false;
  viewDom: Window | HTMLElement = typeof window !== "undefined" ? window : (null as unknown as Window);
  contentDom: HTMLElement | null = null;
  isVertical = true;
  targetScrollPixel = 0;
  scrollViewDelta = 0;
  viewWidthPixel = 0;
  viewHeightPixel = 0;
  contentSize = 0;
  contentSizePixel = 0;
  scrollView = 0;
  progress = 0;
  minScrollPixel = 0.1;
  viewSizePixel = 1;
  scrollMultiplier = 1;
  domRanges = new Map<string | number, ScrollDomRange>();
  useResizeObserver = true;
  tick = -1;
  lastResizeTick = -1;
  resizeObserveTick = -1;
  hasResizeObserved = false;
  dragHistory: DragSample[] = [];
  dragHistoryMaxTime = 0.1;
  isWheelScrolling = false;
  isScrolling = false;
  frictionCoeffFrom = 2.1;
  frictionCoeffTo = 1.9;
  frictionCoeffWeightDivisor = 5;
  minVelocity = -1;
  wheelEaseCoeff = 7.5;
  wheelMultiplier = 1.25;
  scrollPixel = 0;
  velocityPixel = 0;
  lastWrittenScroll = -1;
  private _lastSyncTime = -Infinity;
  private _resizeObserver: ResizeObserver | null = null;
  private _onScrollFn?: () => void;
  private _onKeyDownFn?: (e: KeyboardEvent) => void;

  init(opts: { contentDom?: HTMLElement | null } = {}) {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    if (opts.contentDom !== undefined) this.contentDom = opts.contentDom;
    if (this.contentDom) {
      this.contentDom.style.position = "relative";
      this.contentDom.style.transform = "none";
      if (this.useResizeObserver && typeof ResizeObserver !== "undefined") {
        this._resizeObserver = new ResizeObserver(() => {
          this.hasResizeObserved = true;
          this.resizeObserveTick = this.tick;
        });
        this._resizeObserver.observe(this.contentDom);
      }
    }

    this._onScrollFn = () => {
      const val = this.isVertical ? window.scrollY : window.scrollX;
      if (
        Math.abs(val - this.lastWrittenScroll) <= 2 &&
        performance.now() - this._lastSyncTime < 120
      ) {
        return;
      }
      this.scrollPixel = val;
      this.targetScrollPixel = val;
      this.lastWrittenScroll = val;
      this.velocityPixel = 0;
    };
    window.addEventListener("scroll", this._onScrollFn, { passive: true });

    this._onKeyDownFn = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") this.scrollToPixel(this.scrollPixel - 100);
      else if (e.key === "ArrowDown") this.scrollToPixel(this.scrollPixel + 100);
      else if (e.key === "PageUp") this.scrollToPixel(this.scrollPixel - this.viewSizePixel);
      else if (e.key === "PageDown") this.scrollToPixel(this.scrollPixel + this.viewSizePixel);
    };
    document.documentElement.addEventListener("keydown", this._onKeyDownFn);
  }

  dispose() {
    this._resizeObserver?.disconnect();
    if (this._onScrollFn) window.removeEventListener("scroll", this._onScrollFn);
    if (this._onKeyDownFn) document.documentElement.removeEventListener("keydown", this._onKeyDownFn);
  }

  getDomRange(ref: Element | [Element, Element], extraOffset = 0, force = false): ScrollDomRange {
    const key = Array.isArray(ref)
      ? `${getElemUuid(ref[0])}_${getElemUuid(ref[1])}`
      : getElemUuid(ref);
    let range = this.domRanges.get(key);
    if (!range) {
      range = new ScrollDomRange(ref, this.isVertical);
      this.domRanges.set(key, range);
    }
    range.update(this.scrollPixel, this.viewSizePixel, extraOffset, force);
    return range;
  }

  scrollTo(target: string | Element | null, offsetScreens = 0, instant = false) {
    const el =
      typeof target === "string"
        ? document.getElementById(target) || document.getElementById(target.replace("-section", ""))
        : target;
    if (el) {
      const r = this.getDomRange(el);
      this.scrollToPixel(r.top + offsetScreens * this.viewSizePixel, instant);
    }
  }

  scrollToPixel(px = 0, instant = false) {
    px = this._clampScrollPixel(px);
    if (instant) {
      this.resetScroll(px);
      this.progress = this.contentSize > 0 ? px / this.contentSizePixel : 0;
    } else {
      this.resetScroll(this.scrollPixel);
      this.targetScrollPixel = px;
      this.isWheelScrolling = true;
    }
    this.syncDom();
  }

  resize(width: number, height: number) {
    this.domRanges.forEach((r) => {
      r.needsUpdate = true;
    });
    if (this.viewDom instanceof Window) {
      width = window.innerWidth;
      height = window.innerHeight;
    } else {
      const rect = this.viewDom.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
    }
    this.viewWidthPixel = width;
    this.viewHeightPixel = height;
    const viewSize = this.isVertical ? height : width;
    if (this.contentDom) {
      const rect = this.contentDom.getBoundingClientRect();
      this.contentSizePixel = this.isVertical ? rect.height : rect.width;
      this.contentSize = Math.max(0, this.contentSizePixel / viewSize - 1);
      if (this.isVertical) {
        document.body.style.height = `${this.contentSizePixel}px`;
        document.body.style.width = "";
      } else {
        document.body.style.width = `${this.contentSizePixel}px`;
        document.body.style.height = "";
      }
    }
    this.targetScrollPixel = this.contentSizePixel * this.progress;
    this.resetScroll(this.targetScrollPixel);
    this.viewSizePixel = viewSize;
    this.lastResizeTick = this.tick;
    this.syncDom();
  }

  private _clampScrollPixel(px: number) {
    const maxScroll = Math.max(0, this.contentSizePixel - this.viewSizePixel);
    return math.clamp(px, 0, maxScroll);
  }

  resetScroll(px: number) {
    this.targetScrollPixel = this.scrollPixel = px;
    this.velocityPixel = 0;
    this.dragHistory.length = 0;
  }

  get isMoveable(): boolean {
    return (
      this.isActive &&
      this.contentSize > 0 &&
      (this.viewDom === window || input.hasThroughElem(this.viewDom as Element, "down"))
    );
  }

  update(dt: number) {
    if (this.hasResizeObserved) {
      this.hasResizeObserved = false;
      if (this.resizeObserveTick !== this.lastResizeTick) {
        this.resize(this.viewWidthPixel, this.viewHeightPixel);
      }
    }

    const prevView = this.scrollView;
    const isDragging =
      input.isDown &&
      ((!this.lockOnDirection && (input.isDragScrollingY || input.isDragScrollingX)) ||
        (this.isVertical && input.isDragScrollingY) ||
        (!this.isVertical && input.isDragScrollingX));
    let delta = 0;

    if (input.isDown && !input.wasDown) this.dragHistory.length = 0;

    if (this.isMoveable) {
      let step = 0;
      if (this.isVertical) {
        if (input.isWheelScrolling || input.isDragScrollingY) step = input.deltaScrollY;
        else if (!this.lockOnDirection && input.isDragScrollingX) {
          step = -input.deltaPixelXY.y + input.deltaWheel;
        }
      } else if (input.isWheelScrolling || input.isDragScrollingX) {
        step = input.deltaScrollX;
      }

      if (input.isWheelScrolling) this.isWheelScrolling = true;
      const now = properties.time;

      if (isDragging) {
        this.dragHistory.push({ time: now, deltaTime: dt, deltaPixel: step });
        while (this.dragHistory.length > 0 && now - this.dragHistory[0].time > this.dragHistoryMaxTime) {
          this.dragHistory.shift();
        }
        this.targetScrollPixel = this.scrollPixel;
        this.isWheelScrolling = false;
        delta = step;
      } else {
        if (input.isDown) this.resetScroll(this.scrollPixel);
        if (this.isWheelScrolling) {
          this.dragHistory.length = 0;
          this.velocityPixel = 0;
          this.targetScrollPixel = this._clampScrollPixel(
            this.targetScrollPixel + step * this.wheelMultiplier
          );
          const diff = this.targetScrollPixel - this.scrollPixel;
          delta = diff * (1 - Math.exp(-this.wheelEaseCoeff * dt));
          if (Math.abs(diff) < this.minScrollPixel) {
            delta = diff;
            this.isWheelScrolling = false;
          }
        } else {
          if (this.dragHistory.length > 0) {
            let weightSum = 0;
            let velSum = 0;
            for (let i = 0; i < this.dragHistory.length; i++) {
              const s = this.dragHistory[i];
              if (s.time > 0) {
                const v = s.deltaPixel / Math.max(1e-4, s.deltaTime);
                const w =
                  s.deltaTime *
                  (this.dragHistory.length === 1
                    ? 1
                    : (s.time - this.dragHistory[0].time) / this.dragHistoryMaxTime);
                velSum += v * w;
                weightSum += w;
              }
            }
            this.velocityPixel = weightSum > 0 ? velSum / weightSum : 0;
            this.dragHistory.length = 0;
          }
          const drag =
            -math.mix(
              this.frictionCoeffFrom,
              this.frictionCoeffTo,
              math.clamp(
                Math.abs(this.velocityPixel / this.viewSizePixel / this.frictionCoeffWeightDivisor),
                0,
                1
              )
            ) * this.velocityPixel;
          this.velocityPixel += drag * dt;
          delta = this.velocityPixel * dt;
        }
      }
    }

    this.scrollPixel = this._clampScrollPixel(this.scrollPixel + delta);
    this.scrollView = this.scrollPixel / this.viewSizePixel;
    this.scrollViewDelta = this.scrollView - prevView;
    this.progress = this.contentSize > 0 ? this.scrollPixel / this.contentSizePixel : 0;
    if (Math.abs(this.targetScrollPixel - this.scrollPixel) < this.minScrollPixel) {
      this.scrollPixel = this.targetScrollPixel;
    }
    if (Math.abs(this.velocityPixel) <= this.minVelocity) {
      this.velocityPixel = 0;
    }
    this.isScrolling =
      this.targetScrollPixel !== this.scrollPixel || Math.abs(this.velocityPixel) > 0;
    this.syncDom();
    this.tick++;
  }

  syncDom() {
    if (!this.contentDom) return;
    const domScroll = Math.round(this.scrollPixel);
    if (domScroll !== this.lastWrittenScroll) {
      this._lastSyncTime = performance.now();
      this.lastWrittenScroll = domScroll;
      if (this.isVertical) window.scrollTo({ top: domScroll, behavior: "instant" });
      else window.scrollTo({ left: domScroll, behavior: "instant" });
    }
  }
}

class ScrollManager extends ScrollPane {
  isBtn = false;
  btnRatio = 0;
  scrollBarCenter = 0;
  isModalOpen = false;

  private _domIndicator: HTMLElement | null = null;
  private _domIndicatorBar: HTMLElement | null = null;
  private _moveableHeight = 1;
  private _indicatorActiveRatio = 0;
  private _lastInteractiveTime = -Infinity;
  private _isIndicatorActive = false;
  private _barHeight = 0;

  override init() {
    super.init({ contentDom: document.getElementById("site-content") });
    this._domIndicator = document.getElementById("scroll-indicator");
    this._domIndicatorBar = document.getElementById("scroll-indicator__bar");
    input.onClicked.add(() => {
      if (this.isBtn && input.hasThroughElem(this._domIndicatorBar, "down")) {
        this.scrollTo("open-weight");
      }
    });
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    if (!this._domIndicatorBar || !this._domIndicator) return;
    this._barHeight = this._domIndicatorBar.getBoundingClientRect().height;
    this._moveableHeight = Math.max(
      1,
      this._domIndicator.getBoundingClientRect().height - this._barHeight
    );
  }

  override get isMoveable(): boolean {
    return super.isMoveable && !this.isModalOpen;
  }

  override update(dt: number) {
    const mobile = properties.useMobileLayout;
    let draggingIndicator = false;
    this.btnRatio = math.saturate(this.btnRatio + (this.isBtn ? 3 : -3) * dt);
    if (mobile) {
      this.btnRatio = 0;
      this.isBtn = false;
    } else if (input.isDown && input.hasThroughElem(this._domIndicatorBar, "down")) {
      draggingIndicator = true;
    }

    if (draggingIndicator) {
      this.scrollToPixel(
        this.scrollPixel +
          input.deltaPixelXY.y * this.contentSize * (this.viewSizePixel / this._moveableHeight),
        true
      );
    }

    super.update(dt);

    if (Math.abs(this.scrollViewDelta) > 0) {
      this._lastInteractiveTime = properties.time;
      this._isIndicatorActive = true;
    } else if (properties.time > this._lastInteractiveTime + 0.5) {
      this._isIndicatorActive = false;
    }

    this._indicatorActiveRatio = math.clamp(
      this._indicatorActiveRatio + (this._isIndicatorActive ? 2 : -2) * dt,
      0,
      1
    );

    if (this._domIndicatorBar) {
      let x = math.fit(this.btnRatio, 0, 1, mobile ? 52 : 46, 0, ease.cubicInOut);
      x = math.fit(properties.startTime, 0.5, 1, 61, x, ease.cubicInOut);
      const y =
        this.contentSize > 0
          ? this._moveableHeight * (this.scrollView / this.contentSize)
          : 0;
      this._domIndicatorBar.style.transform = `translate3d(${x}px,${y}px,0)`;
      this._domIndicatorBar.style.opacity = String(mobile ? this._indicatorActiveRatio : 1);
      this._domIndicatorBar.style.cursor = this.isBtn ? "pointer" : "default";
      this.scrollBarCenter =
        properties.height > 0 ? (y + this._barHeight * 0.5) / properties.height : 0;
    }
  }
}

export const scrollManager = new ScrollManager();

import { Vector2 } from "three";
import { browser } from "./browser";
import { math } from "./math";
import { properties } from "./properties";
import { SecondOrderDynamics } from "./secondOrderDynamics";
import { MinSignal } from "./signal";

function normalizeWheelPixelY(event: WheelEvent): number {
  let y = 0;
  if ("deltaY" in event) y = event.deltaY;
  else if ("wheelDelta" in (event as unknown as Record<string, number>)) {
    y = -(event as unknown as Record<string, number>).wheelDelta / 120 * 10;
  }
  if (y && event.deltaMode) {
    y *= event.deltaMode === 1 ? 40 : 800;
  }
  return y;
}

class InputManager {
  onDowned = new MinSignal<[PointerLikeEvent]>();
  onMoved = new MinSignal<[PointerLikeEvent]>();
  onUped = new MinSignal<[PointerLikeEvent]>();
  onClicked = new MinSignal<[PointerLikeEvent]>();
  onWheeled = new MinSignal<[EventTarget | null]>();
  onXScrolled = new MinSignal<[EventTarget | null]>();
  onYScrolled = new MinSignal<[EventTarget | null]>();

  wasDown = false;
  isDown = false;
  downTime = 0;
  hasClicked = false;
  hasMoved = false;
  hadMoved = false;
  justClicked = false;

  mouseXY = new Vector2();
  private _prevMouseXY = new Vector2();
  prevMouseXY = new Vector2();
  mousePixelXY = new Vector2();
  private _prevMousePixelXY = new Vector2();
  prevMousePixelXY = new Vector2();
  downXY = new Vector2();
  downPixelXY = new Vector2();
  deltaXY = new Vector2();
  private _deltaXY = new Vector2();
  deltaPixelXY = new Vector2();
  private _deltaPixelXY = new Vector2();
  deltaDownXY = new Vector2();
  deltaDownPixelXY = new Vector2();
  deltaDownPixelDistance = 0;

  deltaWheel = 0;
  deltaDragScrollX = 0;
  deltaScrollX = 0;
  deltaDragScrollY = 0;
  deltaScrollY = 0;
  isDragScrollingX = false;
  isDragScrollingY = false;
  isWheelScrolling = false;
  dragScrollXMomentum = 0;
  dragScrollYMomentum = 0;
  dragScrollMomentumMultiplier = 10;
  canDesktopDragScroll = false;
  needsCheckDragScrollDirection = false;
  lastScrollXDirection = 0;
  lastScrollYDirection = 0;

  easedMouseDynamics: Record<string, SecondOrderDynamics<Vector2>> = {};
  dragScrollDynamic!: SecondOrderDynamics<Vector2>;
  goboClickDynamic!: SecondOrderDynamics<Vector2>;

  downThroughElems: Element[] = [];
  currThroughElems: Element[] = [];
  prevThroughElems: Element[] = [];
  clickThroughElems: Element[] = [];

  private _cleanupFns: Array<() => void> = [];

  preInit() {
    const el = document.documentElement;
    const onDown = this._onDown.bind(this);
    const onMove = this._onMove.bind(this);
    const onUp = this._onUp.bind(this);
    const onWheel = this._onWheel.bind(this);
    const onTouchStart = (e: TouchEvent) => this._onDown(e.changedTouches[0] || e.touches[0]);
    const onTouchMove = (e: TouchEvent) => this._onMove(e.changedTouches[0] || e.touches[0]);
    const onTouchEnd = (e: TouchEvent) => this._onUp(e.changedTouches[0] || e.touches[0]);

    el.addEventListener("mousedown", onDown);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("mousemove", onMove);
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("mouseup", onUp);
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("dragend", onUp);

    this._cleanupFns.push(() => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("mousemove", onMove);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("mouseup", onUp);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("dragend", onUp);
    });

    this.addEasedInput("default", 1.35, 0.5, 1.25);
    this.dragScrollDynamic = this.addEasedInput("dragScroll", 2, 1, 1);
    this.goboClickDynamic = this.addEasedInput("gobo", 1, 0.3, 2);

    this.onUped.addOnce(() => {
      properties.onFirstClicked.dispatch();
    });
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
  }

  resize() {
    for (const key in this.easedMouseDynamics) {
      this.easedMouseDynamics[key].reset();
    }
  }

  update(dt: number) {
    for (const key in this.easedMouseDynamics) {
      const d = this.easedMouseDynamics[key];
      d.target.copy(this.mouseXY);
      d.update(dt);
    }
  }

  addEasedInput(key: string, f = 1.5, z = 0.8, r = 2) {
    return (this.easedMouseDynamics[key] = new SecondOrderDynamics(new Vector2(), f, z, r));
  }

  postUpdate() {
    this.prevThroughElems = this.currThroughElems.slice();
    this.deltaWheel = 0;
    this.deltaDragScrollX = 0;
    this.deltaDragScrollY = 0;
    this.deltaScrollX = 0;
    this.deltaScrollY = 0;
    this.dragScrollXMomentum = 0;
    this.dragScrollYMomentum = 0;
    this.deltaXY.set(0, 0);
    this.deltaPixelXY.set(0, 0);
    this.prevMouseXY.copy(this.mouseXY);
    this.prevMousePixelXY.copy(this.mousePixelXY);
    this.hadMoved = this.hasMoved;
    this.wasDown = this.isDown;
    this.justClicked = false;
    this.isWheelScrolling = false;
  }

  private _onWheel(e: WheelEvent) {
    const px = math.clamp(normalizeWheelPixelY(e), -200, 200);
    this.deltaWheel += px;
    this.deltaScrollX = this.deltaDragScrollX + this.deltaWheel;
    this.deltaScrollY = this.deltaDragScrollY + this.deltaWheel;
    this.lastScrollXDirection = this.deltaWheel > 0 ? 1 : -1;
    this.lastScrollYDirection = this.deltaWheel > 0 ? 1 : -1;
    this.isWheelScrolling = true;
    this.onWheeled.dispatch(e.target);
    this.onXScrolled.dispatch(e.target);
    this.onYScrolled.dispatch(e.target);
  }

  private _onDown(e: PointerLikeEvent) {
    if (!e || e.button === 2 || e.button === 1) return;
    this.isDown = true;
    this.downTime = Date.now();
    this.prevThroughElems.length = 0;
    this._setThroughElementsByEvent(e, this.downThroughElems);
    this._getInputXY(e, this.downXY);
    this._getInputPixelXY(e, this.downPixelXY);
    this._prevMouseXY.copy(this.downXY);
    this._prevMousePixelXY.copy(this.downPixelXY);
    this._deltaXY.set(0, 0);
    this._deltaPixelXY.set(0, 0);
    this._getInputXY(e, this.mouseXY);
    this.dragScrollDynamic.reset(this.mouseXY);
    this.isDragScrollingX = false;
    this.isDragScrollingY = false;
    this.needsCheckDragScrollDirection = false;
    this._onMove(e);
    this.onDowned.dispatch(e);
    this.needsCheckDragScrollDirection = true;
  }

  private _onMove(e: PointerLikeEvent) {
    if (!e || e.button === 2 || e.button === 1) return;
    this._getInputXY(e, this.mouseXY);
    this._getInputPixelXY(e, this.mousePixelXY);
    this._deltaXY.copy(this.mouseXY).sub(this._prevMouseXY);
    this._deltaPixelXY.copy(this.mousePixelXY).sub(this._prevMousePixelXY);
    this._prevMouseXY.copy(this.mouseXY);
    this._prevMousePixelXY.copy(this.mousePixelXY);
    this.deltaXY.add(this._deltaXY);
    this.deltaPixelXY.add(this._deltaPixelXY);
    this.hasMoved = this._deltaXY.length() > 0;

    if (this.isDown) {
      this.deltaDownXY.copy(this.mouseXY).sub(this.downXY);
      this.deltaDownPixelXY.copy(this.mousePixelXY).sub(this.downPixelXY);
      this.deltaDownPixelDistance = this.deltaDownPixelXY.length();

      if (browser.isMobile || this.canDesktopDragScroll) {
        if (this.needsCheckDragScrollDirection) {
          this.isDragScrollingX = Math.abs(this._deltaPixelXY.x) > Math.abs(this._deltaPixelXY.y);
          this.isDragScrollingY = !this.isDragScrollingX;
          this.needsCheckDragScrollDirection = false;
        }
        if (this.isDragScrollingX) {
          this.deltaDragScrollX += -this._deltaPixelXY.x;
          this.deltaScrollX += -this._deltaPixelXY.x + this.deltaWheel;
          this.lastScrollXDirection = this.deltaDragScrollX > 0 ? 1 : -1;
          this.onXScrolled.dispatch(e.target);
        }
        if (this.isDragScrollingY) {
          this.deltaDragScrollY += -this._deltaPixelXY.y;
          this.deltaScrollY += -this._deltaPixelXY.y + this.deltaWheel;
          this.lastScrollYDirection = this.deltaDragScrollY > 0 ? 1 : -1;
          this.onYScrolled.dispatch(e.target);
        }
      }
    }

    this._setThroughElementsByEvent(e, this.currThroughElems);
    this.onMoved.dispatch(e);
  }

  private _onUp(e: PointerLikeEvent) {
    if (!e || e.button === 2 || e.button === 1 || !this.isDown) return;
    const dx = e.clientX - this.downPixelXY.x;
    const dy = e.clientY - this.downPixelXY.y;
    if (Math.sqrt(dx * dx + dy * dy) < 40 && Date.now() - this.downTime < 300) {
      this._setThroughElementsByEvent(e, this.clickThroughElems);
      this._getInputXY(e, this.mouseXY);
      this.hasClicked = true;
      this.justClicked = true;
      this.onClicked.dispatch(e);
    }
    this.deltaDownXY.set(0, 0);
    this.deltaDownPixelXY.set(0, 0);
    this.deltaDownPixelDistance = 0;
    this.dragScrollXMomentum =
      this.dragScrollDynamic.valueVel.y *
      properties.viewportWidth *
      this.dragScrollMomentumMultiplier *
      properties.deltaTime;
    this.dragScrollYMomentum =
      this.dragScrollDynamic.valueVel.y *
      properties.viewportHeight *
      this.dragScrollMomentumMultiplier *
      properties.deltaTime;
    this.isDown = false;
    this.needsCheckDragScrollDirection = false;
    this.onUped.dispatch(e);
  }

  private _getInputXY(e: PointerLikeEvent, out: Vector2) {
    const vw = properties.viewportWidth || 1;
    const vh = properties.viewportHeight || 1;
    return out.set((e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2);
  }

  private _getInputPixelXY(e: PointerLikeEvent, out: Vector2) {
    out.set(e.clientX, e.clientY);
  }

  private _setThroughElementsByEvent(e: PointerLikeEvent, list: Element[]) {
    let cur = e.target as Node | null;
    list.length = 0;
    while (cur && cur.parentNode) {
      if (cur instanceof Element) list.push(cur);
      cur = cur.parentNode;
    }
  }

  hasThroughElem(el: Element | null, mode: "down" | "curr" | "prev" | "click" = "curr"): boolean {
    if (!el) return false;
    const list =
      mode === "down"
        ? this.downThroughElems
        : mode === "prev"
          ? this.prevThroughElems
          : mode === "click"
            ? this.clickThroughElems
            : this.currThroughElems;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i] === el) return true;
    }
    return false;
  }

  hasThroughElemWithClass(
    className: string,
    mode: "down" | "curr" | "prev" | "click" = "curr"
  ): Element | null {
    const list =
      mode === "down"
        ? this.downThroughElems
        : mode === "prev"
          ? this.prevThroughElems
          : mode === "click"
            ? this.clickThroughElems
            : this.currThroughElems;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].classList?.contains(className)) return list[i];
    }
    return null;
  }
}

export interface PointerLikeEvent {
  clientX: number;
  clientY: number;
  button?: number;
  target: EventTarget | null;
}

export const input = new InputManager();

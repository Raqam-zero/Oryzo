import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { SplitText } from "./sectionBase";

interface FlipperElement extends HTMLElement {
  __isFlipper?: boolean;
  __isFlipped?: boolean;
  __flipRatio?: number;
  __speed?: number;
  __dir?: number;
  __targets?: FlipperTarget[];
}

interface FlipperTarget extends HTMLElement {
  __splitText?: SplitText;
}

class LetterFlippersController {
  private _domList: FlipperElement[] = [];
  private _hoverDom: FlipperElement | null = null;

  add(el: HTMLElement, targets?: NodeListOf<Element> | HTMLElement[]) {
    const flipper = el as FlipperElement;
    if (flipper.__isFlipper) return;
    flipper.__isFlipper = true;
    flipper.__isFlipped = false;
    flipper.__flipRatio = 0;
    flipper.__speed = 1;
    flipper.__dir = 1;

    const list = targets
      ? (Array.from(targets) as FlipperTarget[])
      : [el as FlipperTarget];
    flipper.__targets = list;
    this._domList.push(flipper);

    let maxChars = 1;
    for (let i = 0; i < list.length; i++) {
      const target = list[i];
      const st = SplitText.create(target, {
        type: "chars",
        autoSplit: false,
        mask: "chars",
      });
      target.__splitText = st;
      maxChars = Math.max(maxChars, st.chars.length);

      for (let j = 0; j < st.chars.length; j++) {
        const ch = st.chars[j] as HTMLElement;
        const clone = document.createElement("div");
        clone.style.position = "absolute";
        clone.style.top = "100%";
        clone.style.left = "0";
        clone.textContent = ch.textContent;
        ch.appendChild(clone);
      }
    }

    flipper.__speed = 2 + 4 / maxChars;
  }

  update(dt: number) {
    let hovered: FlipperElement | null = null;
    for (let i = 0; i < input.currThroughElems.length; i++) {
      const el = input.currThroughElems[i] as FlipperElement;
      if (el.__isFlipper) {
        hovered = el;
        break;
      }
    }

    if (this._hoverDom && this._hoverDom !== hovered) {
      this._hoverDom.__isFlipped = false;
      this._hoverDom = null;
    }

    if (hovered && hovered !== this._hoverDom) {
      this._hoverDom = hovered;
      this._hoverDom.__isFlipped = true;
      this._hoverDom.__dir = input.deltaXY.x > 0 ? 1 : -1;
    }

    for (let i = 0; i < this._domList.length; i++) {
      const item = this._domList[i];
      const nextRatio = math.saturate(
        (item.__flipRatio ?? 0) + (item.__isFlipped ? 1 : -1) * (item.__speed ?? 1) * dt
      );
      if (item.__flipRatio !== nextRatio) {
        item.__flipRatio = nextRatio;
        const targets = item.__targets ?? [];
        for (let j = 0; j < targets.length; j++) {
          const chars = targets[j].__splitText?.chars ?? [];
          for (let k = 0; k < chars.length; k++) {
            let t = chars.length > 1 ? k / (chars.length - 1) : 0;
            if ((item.__dir ?? 1) < 0) t = 1 - t;
            const y = math.fit(nextRatio, t * 0.4, t * 0.4 + 0.6, 0, 1, ease.backOut);
            (chars[k] as HTMLElement).style.transform = `translate3d(0,${y * -100}%, 0)`;
          }
        }
      }
    }
  }

  dispose() {
    for (let i = 0; i < this._domList.length; i++) {
      const item = this._domList[i];
      const targets = item.__targets ?? [];
      for (let j = 0; j < targets.length; j++) {
        targets[j].__splitText?.revert();
        delete targets[j].__splitText;
      }
      delete item.__isFlipper;
      delete item.__targets;
    }
    this._domList.length = 0;
    this._hoverDom = null;
  }
}

export const letterFlippers = new LetterFlippersController();

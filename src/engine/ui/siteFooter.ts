import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { resplitText, SplitText } from "./sectionBase";

class SiteFooterController {
  private _domContainer: HTMLElement | null = null;
  private _domScroll: HTMLElement | null = null;
  private _domScrollSplitText: SplitText | null = null;
  private _domScrollWheel: SVGElement | null = null;
  private _domScrollArrowWrapper: HTMLElement | null = null;
  private _domScrollArrowList: NodeListOf<SVGElement> | null = null;

  private _scrollSide: "left" | "center" | "right" = "left";
  private _scrollOffset = 0;
  private _scrollRatio = 0;
  private _theme: "dark" | "light" = "dark";

  preInit() {
    this._domContainer = document.getElementById("site-footer");
    if (!this._domContainer) return;

    this._domScroll = this._domContainer.querySelector("#site-footer-scroll");
    if (!this._domScroll) return;

    const textEl = this._domScroll.querySelector("#site-footer-scroll-text");
    if (textEl) {
      this._domScrollSplitText = SplitText.create(textEl, {
        type: "chars",
        autoSplit: false,
      });
    }
    this._domScrollWheel = this._domScroll.querySelector("#site-footer-scroll-icon > svg");
    this._domScrollArrowWrapper = this._domScroll.querySelector("#site-footer-scroll-arrow");
    this._domScrollArrowList = this._domScrollArrowWrapper?.querySelectorAll("svg") ?? null;
  }

  init() {}

  resize(width: number, height: number) {
    void width;
    void height;
    if (this._domScrollSplitText) {
      resplitText(this._domScrollSplitText);
    }
  }

  setTheme(theme: "dark" | "light") {
    this._theme = theme;
  }

  setScroll(side: "left" | "center" | "right", offset: number, ratio: number) {
    this._scrollSide = side;
    this._scrollOffset = offset;
    this._scrollRatio = ratio;
  }

  update(dt: number) {
    void dt;
    if (!this._domContainer || !this._domScroll) return;
    const range = scrollManager.getDomRange(this._domScroll);
    const visible = this._scrollRatio > 0;
    this._domScroll.style.visibility = visible ? "visible" : "hidden";

    if (visible) {
      const r = this._scrollRatio * math.fit(properties.startTime, 0.5, 1.5, 0, 1);
      let x = this._scrollOffset;
      if (this._scrollSide === "center") {
        x += (properties.viewportWidth - properties.paddingX * 2 - range.width) / 2;
      } else if (this._scrollSide === "right") {
        x += properties.viewportWidth - properties.paddingX * 2 - range.width;
      }
      this._domScroll.style.transform = `translate3d(${x}px, 0, 0)`;

      const pulse = math.fit(properties.time % 1.75, 0, 1, 0, 1, ease.expoInOut);
      if (this._domScrollWheel) {
        this._domScrollWheel.style.transform = `rotate(${properties.time}rad) scale(${math.fit(r, 0, 1, 0.5, 1, ease.backOut)})`;
        this._domScrollWheel.style.opacity = String(math.fit(r, 0, 0.5, 0, 0.6));
      }
      if (this._domScrollArrowWrapper) {
        this._domScrollArrowWrapper.style.transform = `translate3d(0, ${pulse * 0.5}em, 0)`;
      }
      if (this._domScrollArrowList && this._domScrollArrowList.length >= 2) {
        this._domScrollArrowList[0].style.opacity = String(pulse * r);
        this._domScrollArrowList[1].style.opacity = String((1 - pulse) * r);
      }
      if (this._domScrollSplitText) {
        const chars = this._domScrollSplitText.chars;
        for (let i = 0; i < chars.length; i++) {
          const t = chars.length > 1 ? i / (chars.length - 1) : 0;
          (chars[i] as HTMLElement).style.opacity = String(math.fit(r, t * 0.3, 0.7 + t * 0.3, 0, 1));
        }
      }
    }

    this._domContainer.classList.toggle("is-light", this._theme === "light");
  }
}

export const siteFooter = new SiteFooterController();

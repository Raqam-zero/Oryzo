import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { Section } from "../ui/sectionBase";
import { siteFooter } from "../ui/siteFooter";

interface SocialItemEl extends HTMLElement {
  __moveDomList?: NodeListOf<HTMLElement>;
  __from?: number;
  __to?: number;
  __offset?: number;
  __offsetRange?: number;
}

class SocialContentSectionController extends Section {
  private _domInner!: HTMLElement;
  private _domItemsWrapper!: HTMLElement;
  private _domItems!: NodeListOf<SocialItemEl>;
  private _domItemClippers!: NodeListOf<HTMLElement>;
  private _domItemInners!: NodeListOf<HTMLElement>;
  private _domProgressItems!: NodeListOf<HTMLElement>;

  private _movableWidth = 0;
  private _isUnclipped = false;
  private _clipRatio = 0;
  private _easedOffsetX = 0;
  private _sectionInnerWidth = 0;
  private _hasResized = false;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "social-content");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domItemsWrapper = c.querySelector("#social-content-items-wrapper")!;
    this._domItems = rootEl.querySelectorAll<SocialItemEl>(".social-content-item");
    this._domItemClippers = rootEl.querySelectorAll(".social-content-item-clipper");
    this._domItemInners = rootEl.querySelectorAll(".social-content-item-inner");
    this._domProgressItems = rootEl.querySelectorAll(".social-content-progress-item");

    for (let i = 0; i < this._domItems.length; i++) {
      const item = this._domItems[i];
      item.__moveDomList = item.querySelectorAll(".social-content-item-bg,.social-content-item-cover");
    }
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    this._domItemsWrapper.style.transform = "translateZ(0)";
    const mobile = properties.useMobileLayout;

    for (let i = 0; i < this._domItems.length; i++) {
      this._domItems[i].style.transform = "translateZ(0)";
    }

    this._sectionInnerWidth = mobile ? this._domInner.getBoundingClientRect().width : width;
    const wrapperRect = this._domItemsWrapper.getBoundingClientRect();
    this._movableWidth = mobile
      ? this._sectionInnerWidth * this._domItems.length
      : wrapperRect.width - this._sectionInnerWidth;

    this.domContainer.style.height = `${this._movableWidth + properties.viewportHeight}px`;

    const range = (200 / 1080) * wrapperRect.height;
    for (let i = 0; i < this._domItems.length; i++) {
      const item = this._domItems[i];
      item.style.transform = "translateZ(0)";
      const moveList = item.__moveDomList ?? [];
      for (let j = 0; j < moveList.length; j++) {
        (moveList[j] as HTMLElement).style.transform = "translateZ(0)";
      }
      const rect = item.getBoundingClientRect();
      if (mobile) {
        item.__from = this._sectionInnerWidth * i;
        item.__to = this._sectionInnerWidth * (i + 1);
        item.__offset = 0;
        item.__offsetRange = 0;
      } else {
        item.__from = rect.left - wrapperRect.left - this._sectionInnerWidth;
        item.__to = rect.right - wrapperRect.left;
        item.__offset = 0;
        item.__offsetRange = range;
      }
    }

    this._hasResized = true;
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const r = scrollManager.getDomRange(this.domContainer);
    const s = r.showScreenOffset;
    const h = r.hideScreenOffset;
    const active = r.isActive;

    this._isUnclipped = s < 0;
    const shouldClip = this._isUnclipped || s > 0.4;
    this._clipRatio = this._isUnclipped ? 0 : math.saturate(this._clipRatio + (shouldClip ? dt * 1.5 : 0));

    const clipW = mobile ? 1 : ease.expoInOut(this._clipRatio);
    for (let i = 0; i < this._domItemClippers.length; i++) {
      this._domItemClippers[i].style.width = `${clipW * 100}%`;
    }

    const scrollX = math.clamp((s - 1) * properties.viewportHeight, 0, this._movableWidth);
    if (!mobile) {
      this._domItemsWrapper.style.transform = `translate3d(${-scrollX}px, 0, 0)`;
    }

    this._easedOffsetX = this._hasResized
      ? scrollX
      : math.mix(this._easedOffsetX, scrollX, 1 - Math.exp(-dt * 10));

    if (active) {
      let currentIdx = 0;
      for (let i = 0; i < this._domItems.length; i++) {
        const item = this._domItems[i];
        const inner = this._domItemInners[i];
        const isLast = i === this._domItems.length - 1;
        const from = item.__from ?? 0;
        const to = item.__to ?? 0;
        const offRange = item.__offsetRange ?? 0;

        let shiftX = 0;
        let op = 1;
        if (mobile) {
          shiftX = math.fit(this._easedOffsetX + this._sectionInnerWidth, from, to, this._sectionInnerWidth, 0);
          op = isLast ? 1 : math.fit(this._easedOffsetX, to - this._sectionInnerWidth * 0.75, to, 1, 0);
          if (this._easedOffsetX + this._sectionInnerWidth < from) op = 0;
        } else {
          shiftX = math.fit(this._easedOffsetX, from, to, -offRange, 0);
        }

        if (this._easedOffsetX >= from) currentIdx = i;
        inner.style.opacity = String(op);
        item.style.visibility = op > 0 ? "visible" : "hidden";

        if (mobile) {
          item.style.transform = `translate3d(${shiftX}px, 0, 0)`;
        } else {
          const list = item.__moveDomList ?? [];
          for (let j = 0; j < list.length; j++) {
            (list[j] as HTMLElement).style.transform = `translate3d(${shiftX + (item.__offset ?? 0)}px, 0, 0)`;
          }
        }
      }

      for (let i = 0; i < this._domProgressItems.length; i++) {
        this._domProgressItems[i].classList.toggle("is-active", i === currentIdx);
      }

      const footerScroll = math.fit(s, 0.9, 1.4, 0, 1) * math.fit(h, -1.5, -1, 1, 0);
      if (mobile) siteFooter.setScroll("right", 0, footerScroll);
      else siteFooter.setScroll("center", 0, footerScroll);
    }

    this._hasResized = false;
  }
}

export const socialContentSection = new SocialContentSectionController();

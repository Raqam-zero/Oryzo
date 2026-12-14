import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { stackScene } from "../webgl/stackScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { siteHeader } from "../ui/siteHeader";

class TestimoniesStars {
  svg: SVGElement;
  list: NodeListOf<SVGUseElement>;

  constructor(svg: SVGElement) {
    this.svg = svg;
    this.list = this.svg.querySelectorAll("use");
  }

  update() {}
}

class TestimoniesTableItem {
  index: number;
  domContainer: HTMLElement;
  domRating: HTMLElement;
  stars: TestimoniesStars;
  domTitle: HTMLElement;
  domAuthorName: HTMLElement;
  domAuthorDesc: HTMLElement;
  titleText: SplitText;
  domImageWrapper: HTMLElement;
  prevDomDashedLine: HTMLElement;
  nextDomDashedLine: HTMLElement;

  constructor(
    index: number,
    el: HTMLElement,
    prevDashline: HTMLElement,
    nextDashline: HTMLElement
  ) {
    this.index = index;
    this.domContainer = el;
    this.domRating = el.querySelector(".testimonies-table-rating")!;
    this.stars = new TestimoniesStars(this.domRating.querySelector("svg")!);
    this.domTitle = el.querySelector(".testimonies-table-item-content-title")!;
    this.domAuthorName = el.querySelector(".testimonies-table-item-content-author-name")!;
    this.domAuthorDesc = el.querySelector(".testimonies-table-item-content-author-desc")!;
    this.titleText = new SplitText(this.domTitle, {
      type: "lines,chars",
      autoSplit: false,
    });
    this.domImageWrapper = el.querySelector(".testimonies-table-item-image-wrapper")!;
    this.prevDomDashedLine = prevDashline;
    this.nextDomDashedLine = nextDashline;
  }

  resize() {
    this.titleText.revert();
    resplitText(this.titleText);
  }

  update() {
    const r = scrollManager.getDomRange(this.domContainer);
    const center = r.showScreenOffset - r.height / Math.max(1, properties.viewportHeight) / 2;
    const enter = math.fit(center, 0.15, 0.45, 0, 1);
    const chars = this.titleText.chars;
    for (let i = 0; i < chars.length; i++) {
      const p = chars.length > 1 ? i / (chars.length - 1) : 0;
      (chars[i] as HTMLElement).style.opacity = String(math.fit(enter, p * 0.5, 0.5 + p * 0.5, 0.2, 1));
    }

    const alphaIn = math.fit(enter, 0, 1, 0.2, 1);
    const alphaOut = math.fit(center, 0.55, 0.85, 1, 0.2);

    this.domRating.style.opacity = String(alphaIn);
    this.domAuthorName.style.opacity = String(alphaIn);
    this.domAuthorDesc.style.opacity = String(alphaIn);
    this.domImageWrapper.style.opacity = String(alphaIn);
    this.domImageWrapper.style.transform = properties.useMobileLayout
      ? "scaleZ(1)"
      : `scale(${math.fit(enter, 0, 1, 0.8, 1)})`;

    if (center > 0.5 && this.prevDomDashedLine) {
      this.prevDomDashedLine.style.opacity = String(alphaOut);
    }
    if (this.nextDomDashedLine) {
      this.nextDomDashedLine.style.opacity = String(alphaIn);
    }
    this.domContainer.style.opacity = String(alphaOut);
  }
}

class TestimoniesSectionController extends Section {
  private _domHeroTitle!: HTMLElement;
  private _domHeroTitleSplit!: SplitText;
  private _domHeroDesc!: HTMLElement;
  private _domHeroDescSplit!: SplitText;
  private _tableItemList: TestimoniesTableItem[] = [];

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "testimonies");
    this._tableItemList = [];
    const c = this.domContainer;
    this._domHeroTitle = c.querySelector("#testimonies-hero-title")!;
    this._domHeroDesc = c.querySelector("#testimonies-hero-desc")!;

    const items = c.querySelectorAll<HTMLElement>(".testimonies-table-item");
    const lines = c.querySelectorAll<HTMLElement>(".o-dashline");
    for (let i = 0; i < items.length; i++) {
      this._tableItemList.push(new TestimoniesTableItem(i, items[i], lines[i], lines[i + 1]));
    }

    this._domHeroTitleSplit = SplitText.create(this._domHeroTitle, {
      type: "lines,chars",
      autoSplit: false,
      mask: "chars",
    });
    this._domHeroDescSplit = SplitText.create(this._domHeroDesc, {
      type: "lines,chars",
      autoSplit: false,
      mask: "chars",
    });
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    for (let i = 0; i < this._tableItemList.length; i++) {
      this._tableItemList[i].resize();
    }
    resplitText(this._domHeroTitleSplit);
    resplitText(this._domHeroDescSplit);
  }

  override update(dt: number) {
    super.update(dt);
    const s = scrollManager.getDomRange(this.domContainer).showScreenOffset;
    if (s > 0.5) siteHeader.changeNav("testimonies");

    stackScene.animation = math.fit(s, 0, 1, 0, 1);
    stackScene.isActive = stackScene.animation > 0;
    stackScene.viewOffsetY = math.fit(s, 0, 1, 1, 0);

    if (s > 0 && s < 2) {
      const tIn = math.fit(s, 0.25, 0.75, 0, 1);
      const tChars = this._domHeroTitleSplit.chars;
      for (let i = 0; i < tChars.length; i++) {
        const p = tChars.length > 1 ? i / (tChars.length - 1) : 0;
        (tChars[i] as HTMLElement).style.opacity = String(math.fit(tIn, p * 0.5, p * 0.5 + 0.5, 0, 1));
      }

      const dIn = math.fit(s, 0.5, 1, 0, 1);
      const dChars = this._domHeroDescSplit.chars;
      for (let i = 0; i < dChars.length; i++) {
        const p = dChars.length > 1 ? i / (dChars.length - 1) : 0;
        (dChars[i] as HTMLElement).style.opacity = String(math.fit(dIn, p * 0.5, p * 0.5 + 0.5, 0, 1));
      }
    }

    for (let i = 0; i < this._tableItemList.length; i++) {
      this._tableItemList[i].update();
    }
  }
}

export const testimoniesSection = new TestimoniesSectionController();

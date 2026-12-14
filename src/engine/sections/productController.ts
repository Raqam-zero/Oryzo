import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { MinSignal } from "../core/signal";
import { cameraControls } from "../webgl/cameraControls";
import { sketches } from "../webgl/sketches";
import { stackScene } from "../webgl/stackScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { testimoniesSection } from "./testimoniesController";

const SKETCH_ORDERS = [3, 1, 2, 5, 4];
const SKETCH_TRANSFORMS = [
  { rot: -0.1, scale: 0.36 },
  { rot: -0.2, scale: 0.28 },
  { rot: 0.2, scale: 0.4 },
  { rot: -0.3, scale: 0.3 },
  { rot: 0.3, scale: 0.3 },
];

interface SplitEl extends HTMLElement {
  __splitText?: SplitText;
}

class ProductSectionController extends Section {
  onOptionChanged = new MinSignal<[number]>();

  private _titleHeight = 0;
  private _domInner!: HTMLElement;
  private _domHero!: HTMLElement;
  private _domHeroInner!: HTMLElement;
  private _domHeroTitleWrapper!: HTMLElement;
  private _domHeroTitle!: HTMLElement;
  private _domDetails!: HTMLElement;
  private _domDetailsInner!: HTMLElement;
  private _domHeroCaption!: HTMLElement;
  private _domHeroOptions!: HTMLElement;
  private _domHeroOptionItemList!: NodeListOf<HTMLElement>;
  private _domDetailsTitleList!: NodeListOf<SplitEl>;
  private _domDetailsDescList!: NodeListOf<SplitEl>;
  private _domDetailsExtraIconList!: NodeListOf<SVGElement>;
  private _domDetailsExtraItemListSubItemList: SplitEl[][] = [];
  private _domCompare!: HTMLElement;

  private _sketchTime = 0;
  private _sketchShowRatio = 0;
  private _optionActiveRatios = [0, 0, 0];
  private _optionIndex = 0;
  private _cleanupFns: Array<() => void> = [];

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "product");
    this._domDetailsExtraItemListSubItemList = [];
    const c = this.domContainer;

    this._domInner = c.querySelector(".section__inner")!;
    this._domHero = c.querySelector("#product-hero")!;
    this._domHeroInner = this._domHero.querySelector("#product-hero-inner")!;
    this._domHeroTitleWrapper = this._domHeroInner.querySelector("#product-hero-title-wrapper")!;
    this._domHeroTitle = this._domHeroInner.querySelector("#product-hero-title")!;
    this._domDetails = c.querySelector("#product-details")!;
    this._domDetailsInner = this._domDetails.querySelector("#product-details-inner")!;
    this._domHeroCaption = c.querySelector("#product-hero-caption")!;
    this._domHeroOptions = c.querySelector("#product-hero-options")!;
    this._domHeroOptionItemList = this._domHeroOptions.querySelectorAll(".product-hero-option-item");

    const onOptClick = this.handleHeroOptionClick.bind(this);
    for (let i = 0; i < this._domHeroOptionItemList.length; i++) {
      this._domHeroOptionItemList[i].addEventListener("click", onOptClick);
    }
    this._cleanupFns.push(() => {
      for (let i = 0; i < this._domHeroOptionItemList.length; i++) {
        this._domHeroOptionItemList[i].removeEventListener("click", onOptClick);
      }
    });

    const onChanged = this.onOptionChange.bind(this);
    this.onOptionChanged.add(onChanged);
    this._cleanupFns.push(() => this.onOptionChanged.remove(onChanged));

    this._domDetailsTitleList = this._domDetails.querySelectorAll("#product-details-title-wrapper span");
    this._domDetailsDescList = this._domDetails.querySelectorAll("#product-details-desc-wrapper div");
    this._domDetailsExtraIconList = this._domDetails.querySelectorAll(".product-details-extra-item svg");

    const extraDivs = this._domDetails.querySelectorAll<SplitEl>(".product-details-extra-item div");
    this._domDetailsExtraItemListSubItemList = [];
    for (let i = 0; i < extraDivs.length; i++) {
      const col = i % 3;
      if (!this._domDetailsExtraItemListSubItemList[col]) {
        this._domDetailsExtraItemListSubItemList[col] = [];
      }
      this._domDetailsExtraItemListSubItemList[col].push(extraDivs[i]);
    }

    for (let i = 0; i < this._optionActiveRatios.length; i++) {
      const titleEl = this._domDetailsTitleList[i];
      const descEl = this._domDetailsDescList[i];
      const subItems = this._domDetailsExtraItemListSubItemList[i] ?? [];
      titleEl.__splitText = SplitText.create(titleEl, {
        type: "lines,chars",
        autoSplit: false,
      });
      descEl.__splitText = SplitText.create(descEl, {
        type: "lines,chars",
        autoSplit: false,
      });
      for (let j = 0; j < subItems.length; j++) {
        subItems[j].__splitText = SplitText.create(subItems[j], {
          type: "lines,chars",
          autoSplit: false,
        });
      }
    }

    this._domCompare = c.querySelector("#product-compare")!;
  }

  override init() {
    super.init();
  }

  onOptionChange(index: number) {
    stackScene.setOption(index);
    for (let i = 0; i < this._domHeroOptionItemList.length; i++) {
      this._domHeroOptionItemList[i].classList.toggle("is-active", i === index);
    }
  }

  handleHeroOptionClick(e: Event) {
    const idStr = (e.currentTarget as HTMLElement).dataset.id ?? "0";
    const id = parseInt(idStr, 10);
    if (this._optionIndex !== id) {
      this._optionIndex = id;
      this.onOptionChanged.dispatch(id);
    }
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    this._titleHeight = this._domHeroTitleWrapper.getBoundingClientRect().height;
    for (let i = 0; i < this._optionActiveRatios.length; i++) {
      const subItems = this._domDetailsExtraItemListSubItemList[i] ?? [];
      resplitText(this._domDetailsTitleList[i].__splitText);
      resplitText(this._domDetailsDescList[i].__splitText);
      for (let j = 0; j < subItems.length; j++) {
        resplitText(subItems[j].__splitText);
      }
    }
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const containerRange = scrollManager.getDomRange(this.domContainer);
    const s = containerRange.showScreenOffset;
    const testimoniesRange = scrollManager.getDomRange(testimoniesSection.domContainer);
    const detailsRange = scrollManager.getDomRange(this._domDetails);
    const innerRange = scrollManager.getDomRange(this._domInner);
    const compareRange = scrollManager.getDomRange(this._domCompare);

    const detailsScreenH = detailsRange.height / Math.max(1, properties.viewportHeight);
    const detailsBotRatio =
      (detailsRange.bottom - containerRange.top) / Math.max(1, properties.viewportHeight);
    const detailsPadHalf =
      (properties.viewportHeight / 2 - detailsRange.height) /
      Math.max(1, properties.viewportHeight) /
      2;

    const exitShift = math.clamp(s - (detailsBotRatio + detailsPadHalf), 0, 0.5);
    const gapY = containerRange.screenY - testimoniesRange.screenY;

    stackScene.animation = math.fit(
      s,
      -gapY / Math.max(1, properties.viewportHeight) + 1,
      1,
      stackScene.animation,
      2
    );
    stackScene.animation = math.fit(s, 1, detailsBotRatio + detailsPadHalf, stackScene.animation, 3);
    if (mobile) {
      stackScene.animation = math.fit(
        s,
        detailsBotRatio + detailsPadHalf,
        containerRange.height / Math.max(1, properties.viewportHeight) + 1,
        stackScene.animation,
        4
      );
    } else {
      stackScene.animation = math.fit(
        s,
        detailsBotRatio + detailsPadHalf,
        (compareRange.screenY - innerRange.screenY) / Math.max(1, properties.viewportHeight) + 1,
        stackScene.animation,
        4
      );
    }

    const mobileOffset = mobile ? -0.19 : 0;
    stackScene.viewOffsetY = math.fit(s, -0.5, 0, stackScene.viewOffsetY, -0.25);
    stackScene.viewOffsetY = math.fit(s, 0, 1, stackScene.viewOffsetY, 0);
    stackScene.viewOffsetY = math.fit(
      s,
      1,
      detailsBotRatio + detailsPadHalf,
      stackScene.viewOffsetY,
      -(s - detailsBotRatio) + 0.5 - detailsScreenH / 2 + mobileOffset,
      ease.sineIn
    );
    stackScene.viewOffsetY += exitShift;

    const active = s > 0 && stackScene.animation < 4;
    this._domHero.style.visibility = active ? "visible" : "hidden";
    this._domDetails.style.visibility = active ? "visible" : "hidden";

    if (!active) {
      this._sketchShowRatio = 0;
      this._sketchTime = 0;
      return;
    }

    const stackEnter = math.fit(stackScene.animation, 2, 3, 0, 1);
    for (let i = 0; i < this._domDetailsTitleList.length; i++) {
      const p = this._domDetailsTitleList.length > 1 ? i / (this._domDetailsTitleList.length - 1) : 0;
      const optEl = this._domHeroOptionItemList[i];
      const op = math.fit(stackEnter, 0.2 + p * 0.3, 0.6 + p * 0.3, 0, 1);
      optEl.style.opacity = String(op);
      optEl.style.transform = `scale(${math.fit(op, 0, 1, 0.5, 1, ease.backOut)})`;
      optEl.style.pointerEvents = op > 0.75 ? "auto" : "none";
    }

    const titleScale = math.fit(s, 1, detailsBotRatio + detailsPadHalf, 1, 0.8);
    const titleShrinkPx = (this._titleHeight * (1 - titleScale)) / 2;
    const mobileShift = mobile ? 0.06 : 0;

    let heroPinY = Math.max(0, s - 1) * properties.viewportHeight;
    heroPinY -=
      math.fit(
        s,
        detailsBotRatio - detailsScreenH,
        detailsBotRatio + detailsPadHalf,
        0,
        (detailsScreenH + detailsPadHalf) / 2 + mobileShift
      ) * properties.viewportHeight;
    heroPinY -= Math.max(0, s - (detailsBotRatio + detailsPadHalf)) * properties.viewportHeight;
    heroPinY += exitShift * properties.viewportHeight;

    this._domHeroCaption.style.transform = `translate3d(0, ${titleShrinkPx}px, 0)`;
    this._domHeroOptions.style.transform = `translate3d(0, ${-titleShrinkPx}px, 0)`;
    this._domHeroTitle.style.transform = `scale(${titleScale})`;
    this._domHeroInner.style.transform = `translate3d(0, ${heroPinY}px, 0) translate3d(0, -50%, 0)`;
    this._domDetailsInner.style.transform = `translate3d(0, ${(exitShift + mobileShift) * properties.viewportHeight}px, 0)`;

    const detailsIn = math.fit(stackEnter, 0.75, 1, 0, 1);
    for (let i = 0; i < this._domDetailsExtraIconList.length; i++) {
      const p =
        this._domDetailsExtraIconList.length > 1
          ? i / (this._domDetailsExtraIconList.length - 1)
          : 0;
      const iconT = math.fit(detailsIn, p * 0.2, p * 0.2 + 0.8, 0, 1);
      const icon = this._domDetailsExtraIconList[i];
      icon.style.transform = `scale(${math.fit(iconT, 0, 1, 0.01, 1, ease.backOut)}) translateY(-50%)`;
      icon.style.opacity = String(math.fit(iconT, 0, 0.5, 0, 1));
    }

    for (let i = 0; i < this._optionActiveRatios.length; i++) {
      const r = (this._optionActiveRatios[i] = math.saturate(
        this._optionActiveRatios[i] + dt * (i === this._optionIndex ? 2 : -1e5)
      ));
      const titleEl = this._domDetailsTitleList[i];
      const descEl = this._domDetailsDescList[i];
      const subs = this._domDetailsExtraItemListSubItemList[i] ?? [];
      const inShift = math.fit(r, 0, 1, -1, 0, ease.cubicOut);
      const subShift = math.fit(r, 0, 1, 1, 0, ease.cubicOut);
      const pe = r === 1 ? "auto" : "none";

      titleEl.style.transform = `translate3d(${inShift}em, 0, 0)`;
      titleEl.style.pointerEvents = pe;
      const tChars = titleEl.__splitText?.chars ?? [];
      for (let j = 0; j < tChars.length; j++) {
        const p = tChars.length > 1 ? j / (tChars.length - 1) : 0;
        (tChars[j] as HTMLElement).style.opacity = String(
          math.fit(r * detailsIn, p * 0.4, p * 0.4 + 0.6, 0, 1)
        );
      }

      descEl.style.transform = `translate3d(${inShift}em, 0, 0)`;
      descEl.style.pointerEvents = pe;
      const dChars = descEl.__splitText?.chars ?? [];
      for (let j = 0; j < dChars.length; j++) {
        const p = dChars.length > 1 ? j / (dChars.length - 1) : 0;
        (dChars[j] as HTMLElement).style.opacity = String(
          math.fit(r * detailsIn, p * 0.4, p * 0.4 + 0.6, 0, 1)
        );
      }

      for (let j = 0; j < subs.length; j++) {
        const subP = subs.length > 1 ? j / (subs.length - 1) : 0;
        const subReveal = math.fit(detailsIn, subP * 0.2, subP * 0.2 + 0.8, 0, 1);
        const sub = subs[j];
        sub.style.transform = `translate3d(${subShift}em, 0, 0)`;
        sub.style.pointerEvents = pe;
        const sChars = sub.__splitText?.chars ?? [];
        for (let k = 0; k < sChars.length; k++) {
          const cp = sChars.length > 1 ? k / (sChars.length - 1) : 0;
          (sChars[k] as HTMLElement).style.opacity = String(
            math.fit(r * subReveal, cp * 0.4, cp * 0.4 + 0.6, 0, 1)
          );
        }
      }
    }

    if (stackScene.animation > 2.5 && stackScene.animation < 4) {
      sketches.isActive = true;
      this._sketchTime += dt;
      this._sketchShowRatio = Math.min(this._sketchShowRatio + dt * 0.75, 1);
      const exitT = math.fit(exitShift, 0.25, 0.5, 0, 1);
      const visScale = math.fit(stackScene.animation, 2.5, 3, 0, 1) * (1 - exitT);
      sketches.offsetX = 0;
      sketches.offsetY = stackScene.viewOffsetY;

      const useDev = cameraControls.isDeviceReady;
      const mx =
        (properties.viewportWidth / Math.max(1, properties.viewportHeight)) *
        (useDev ? cameraControls.deviceVirtualMouseXY.x : input.easedMouseDynamics.default.value.x);
      const my = input.easedMouseDynamics.default.value.y + sketches.offsetY;
      const list = sketches.list;
      const rMul = mobile ? 0.5 : 0.9;
      const sMul = mobile ? 0.5 : 1;

      for (let i = 0; i < list.length; i++) {
        const ord = SKETCH_ORDERS.indexOf(i);
        const mesh = list[i];
        if (ord !== -1) {
          const p = SKETCH_ORDERS.length > 1 ? ord / (SKETCH_ORDERS.length - 1) : 0;
          const enter = math.fit(this._sketchShowRatio, p * 0.15, 0.85 + p * 0.15, 0, 1);
          const ang = Math.PI * 0.5 - (p - 0.5) * 3.1;
          const rad = math.fit(enter, 0, 1, 0.1, rMul, ease.backOut);
          const bx = Math.cos(ang) * rad;
          const by = Math.pow(Math.abs(Math.sin(ang)), 0.25) * Math.sign(Math.sin(ang)) * rad * 0.75;
          const dx = mx - bx;
          const dy = useDev ? 0 : my - by;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const repulse = math.fit(dist, 1.3, 0.3, 0, 1);

          mesh.position.set(bx - dx * repulse * 0.1, by - dy * repulse * 0.1, 0);
          mesh.rotation.z =
            SKETCH_TRANSFORMS[ord].rot +
            repulse * dx * 0.1 +
            Math.sin(this._sketchTime * 0.3 + p * Math.PI * 2) * 0.1;
          mesh.scale.setScalar(
            math.fit(
              this._sketchShowRatio,
              0,
              1,
              0.01,
              SKETCH_TRANSFORMS[ord].scale * math.fit(repulse, 0, 1, 1, 1.05),
              ease.backOut
            ) *
              (1 + Math.sin(this._sketchTime * 0.4 + p * Math.PI * 2) * 0.1) *
              sMul
          );
          mesh.opacity =
            math.fit(
              this._sketchShowRatio,
              0,
              1,
              math.fit(this._sketchShowRatio, 0, 0.3, 0, 1),
              math.fit(repulse, 0, 1, 0, 0.6)
            ) * visScale;
          mesh.blur = math.fit(repulse, 0, 1, 0.5 * this._sketchShowRatio, 0, ease.cubicOut);
        } else {
          mesh.opacity = 0;
        }
      }
    } else {
      this._sketchShowRatio = 0;
      this._sketchTime = 0;
    }
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
  }
}

export const productSection = new ProductSectionController();

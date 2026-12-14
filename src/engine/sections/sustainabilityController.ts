import { Alignment, Fit, Layout, Rive, RuntimeLoader } from "@rive-app/canvas";
import { Color } from "three";
import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { sustainabilityBg, sustainabilityScene, sustainabilityText } from "../webgl/sustainabilityScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { siteFooter } from "../ui/siteFooter";
import { siteHeader } from "../ui/siteHeader";

if (typeof window !== "undefined") {
  RuntimeLoader.setWasmUrl("/wasm/rive.wasm");
}

class RiveAnimation {
  rive: Rive | null = null;
  canvas: HTMLCanvasElement;
  artboard: string;
  src: string;
  private _loaded = false;

  constructor(src: string, artboard: string, canvas: HTMLCanvasElement) {
    this.src = src;
    this.artboard = artboard;
    this.canvas = canvas;
  }

  init() {
    this._loaded = false;
    this.rive = new Rive({
      src: this.src,
      canvas: this.canvas,
      artboard: this.artboard,
      stateMachine: "State Machine 1",
      autoplay: false,
      enableRiveAssetCDN: false,
      shouldDisableRiveListeners: false,
      isTouchScrollEnabled: false,
      layout: new Layout({
        fit: Fit.Contain,
        alignment: Alignment.Center,
      }),
      onLoad: () => {
        this._loaded = true;
        this.rive?.resizeDrawingSurfaceToCanvas();
        this.rive?.play("State Machine 1");
      },
    });
  }

  startAnimation() {
    if (this._loaded) {
      this.rive?.play("State Machine 1");
    }
  }

  onResize() {
    if (this._loaded) {
      this.rive?.resizeDrawingSurfaceToCanvas();
    }
  }

  reset() {
    this.rive?.cleanup();
    this.rive = null;
    this.canvas.getContext("2d")?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.init();
  }

  cleanup() {
    this.rive?.cleanup();
    this.rive = null;
  }
}

interface RiveCanvasEl extends HTMLCanvasElement {
  _rive?: RiveAnimation;
  _isCanvasInview?: boolean;
  _isCanvasOutview?: boolean;
}

interface SustainabilityItemEl extends HTMLElement {
  __titleSplitText?: SplitText;
  __descSplitText?: SplitText;
}

class SustainabilitySectionController extends Section {
  whiteColor = new Color();
  blackColor = new Color();
  riveAnimationHarvesting!: RiveAnimation;
  riveAnimationText!: RiveAnimation;

  private _bodyStyles: CSSStyleDeclaration | null = null;
  private _tmpColor = new Color();
  private _domHero!: HTMLElement;
  private _domHeroInner!: HTMLElement;
  private _domHeroTagline!: HTMLElement;
  private _domHeroTitlePre!: HTMLElement;
  private _domHeroTitleMain!: HTMLElement;
  private _domHeroDesc!: HTMLElement;
  private _domHeroDescSplit!: SplitText;
  private _domItemList!: NodeListOf<SustainabilityItemEl>;
  private _domRiveCanvasHarvesting!: RiveCanvasEl;
  private _domRiveCanvasText!: RiveCanvasEl;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "sustainability");
    this._bodyStyles = window.getComputedStyle(document.body);

    const c = this.domContainer;
    this._domHeroTagline = c.querySelector("#sustainability-tagline")!;
    this._domHeroTitlePre = c.querySelector("#sustainability-title-pre")!;
    this._domHero = c.querySelector("#sustainability-hero")!;
    this._domHeroInner = this._domHero.querySelector("#sustainability-hero-inner")!;
    this._domHeroTitleMain = this._domHero.querySelector("#sustainability-title-main")!;
    this._domHeroDesc = c.querySelector("#sustainability-desc")!;
    this._domHeroDescSplit = SplitText.create(this._domHeroDesc, {
      type: "lines,words,chars",
      autoSplit: false,
    });
    this._domItemList = c.querySelectorAll<SustainabilityItemEl>(".sustainability-item");

    for (let i = 0; i < this._domItemList.length; i++) {
      const item = this._domItemList[i];
      item.__titleSplitText = SplitText.create(item.querySelector(".sustainability-item-title")!, {
        type: "lines,chars",
        autoSplit: false,
      });
      item.__descSplitText = SplitText.create(item.querySelector(".sustainability-item-desc")!, {
        type: "lines,chars",
        autoSplit: false,
      });
    }

    this._domRiveCanvasHarvesting = c.querySelector<RiveCanvasEl>(
      "#sustainability-rive-canvas-harvesting"
    )!;
    this.riveAnimationHarvesting = new RiveAnimation(
      "/rive/oryzo.riv",
      "harvesting",
      this._domRiveCanvasHarvesting
    );
    this.riveAnimationHarvesting.init();
    this._domRiveCanvasHarvesting._rive = this.riveAnimationHarvesting;
    this._domRiveCanvasHarvesting._isCanvasInview = false;
    this._domRiveCanvasHarvesting._isCanvasOutview = false;

    this._domRiveCanvasText = c.querySelector<RiveCanvasEl>("#sustainability-rive-canvas-text")!;
    this.riveAnimationText = new RiveAnimation("/rive/oryzo.riv", "text", this._domRiveCanvasText);
    this.riveAnimationText.init();
    this._domRiveCanvasText._rive = this.riveAnimationText;
    this._domRiveCanvasText._isCanvasInview = false;
    this._domRiveCanvasText._isCanvasOutview = false;
  }

  override init() {
    super.init();
    this.riveAnimationHarvesting.startAnimation();
    this.riveAnimationText.startAnimation();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    if (this._bodyStyles) {
      this.whiteColor.setStyle(this._bodyStyles.getPropertyValue("--color-white").trim() || "#ffedd7");
      this.blackColor.setStyle(this._bodyStyles.getPropertyValue("--color-black").trim() || "#100904");
    }
    resplitText(this._domHeroDescSplit);
    this.riveAnimationHarvesting.onResize();
    this.riveAnimationText.onResize();
  }

  private _checkRiveCanvas(el: RiveCanvasEl) {
    const r = scrollManager.getDomRange(el);
    el.style.opacity = String(math.fit(r.showScreenOffset, 0.1, 0.5, 0, 1));
    const inView = r.showScreenOffset > 0.25 && r.hideScreenOffset < -0.25;
    if (el._isCanvasInview !== inView) {
      el._isCanvasInview = inView;
      if (inView) el._rive?.startAnimation();
    }
    const outView = r.showScreenOffset < 0 || r.hideScreenOffset > 0;
    if (el._isCanvasOutview !== outView) {
      el._isCanvasOutview = outView;
      if (outView) el._rive?.reset();
    }
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const containerRange = scrollManager.getDomRange(this.domContainer);
    const s = containerRange.showScreenOffset;
    const h = containerRange.hideScreenOffset;
    const heroInnerRange = scrollManager.getDomRange(this._domHeroInner);
    const titleMainRange = scrollManager.getDomRange(this._domHeroTitleMain);

    const transition = Math.max(sustainabilityScene.animation - 2, 0);
    const clampedPin = Math.min(4, s - 1) * properties.viewportHeight;

    this._tmpColor.copy(this.whiteColor).lerp(this.blackColor, transition);
    sustainabilityScene.isActive = s >= -1 && h < 0;
    sustainabilityScene.animation = math.fit(s, -1, 0, 0, 1);
    sustainabilityScene.animation = math.fit(s, 0.25, 2.5, sustainabilityScene.animation, 2);
    sustainabilityScene.animation = math.fit(s, 3, 3.5, sustainabilityScene.animation, 3);

    const heroVisible = s >= 1.8 && h < 0;
    this._domHero.style.visibility = heroVisible ? "visible" : "hidden";
    this.domContainer.style.backgroundColor = s > 6 ? "#ffedd7" : "transparent";

    if (s > 4.5) {
      const scOp = math.fit(s, 4.5, 5, 1, 0);
      if (mobile) siteFooter.setScroll("right", 0, scOp);
      else siteFooter.setScroll("center", 0, scOp);
    }

    if (heroVisible) {
      const tagT = math.fit(s, 1.8, 2.5, 0, 1);
      this._domHeroTagline.style.transform = `translateY(${math.fit(tagT, 0, 1, -1, 0, ease.cubicOut)}em)`;
      this._domHeroTagline.style.opacity = String(tagT);

      const preT = math.fit(s, 2, 3, 0, 1);
      this._domHeroTitlePre.style.transform = mobile
        ? `translateY(${math.fit(preT, 0, 1, -0.5, 0, ease.cubicOut)}em)`
        : `translateX(${math.fit(preT, 0, 1, -20, 0, ease.cubicOut)}%)`;
      this._domHeroTitlePre.style.opacity = String(preT);

      const descT = math.fit(s, 1.8, 2.5, 0, 1);
      this._domHero.style.color = "#" + this._tmpColor.getHexString();
      this.domContainer.style.color = "#" + this._tmpColor.getHexString();

      const descChars = this._domHeroDescSplit.chars;
      for (let i = 0; i < descChars.length; i++) {
        const p = descChars.length > 1 ? i / (descChars.length - 1) : 0;
        const ch = descChars[i] as HTMLElement;
        const cIn = math.fit(descT, p * 0.6, p * 0.6 + 0.4, 0, 1, ease.cubicOut);
        ch.style.transform = `translate3d(0,${(1 - cIn) * 0.5}em, 0)`;
        ch.style.opacity = String(cIn);
      }

      if (s > 3.3 && h * properties.viewportHeight + 40 < 0) {
        siteHeader.setTheme("light");
        siteFooter.setTheme("light");
      }

      for (let i = 0; i < this._domItemList.length; i++) {
        const item = this._domItemList[i];
        const is =
          scrollManager.getDomRange(item).showScreenOffset - (mobile ? 0 : 0.1 * i);
        const titleT = math.fit(is, 0.15, 0.5, 0, 1);
        const descDelay = i > 0 ? (mobile ? 0.3 : 0.05) : 0;
        const descItemT = math.fit(is - descDelay, 0.3, 0.6, 0, 1);

        const tSplit = item.__titleSplitText;
        if (tSplit) {
          for (let j = 0; j < tSplit.chars.length; j++) {
            const p = tSplit.chars.length > 1 ? j / (tSplit.chars.length - 1) : 0;
            (tSplit.chars[j] as HTMLElement).style.opacity = String(
              math.fit(titleT, p * 0.6, p * 0.6 + 0.3, 0, 1)
            );
          }
        }

        const dSplit = item.__descSplitText;
        if (dSplit) {
          for (let j = 0; j < dSplit.chars.length; j++) {
            const p = dSplit.chars.length > 1 ? j / (dSplit.chars.length - 1) : 0;
            (dSplit.chars[j] as HTMLElement).style.opacity = String(
              math.fit(descItemT, p * 0.6, p * 0.6 + 0.4, 0, 1)
            );
          }
        }
      }
    }

    this._checkRiveCanvas(this._domRiveCanvasHarvesting);
    this._checkRiveCanvas(this._domRiveCanvasText);

    sustainabilityText.color.copy(this._tmpColor);
    sustainabilityText.transitionRatio = transition;

    const shiftY = Math.max(0, s - 1) * properties.viewportHeight - Math.max(0, clampedPin);
    sustainabilityText.rect.set(
      titleMainRange.screenX,
      titleMainRange.screenY - heroInnerRange.screenY - shiftY,
      titleMainRange.width,
      titleMainRange.height
    );
    sustainabilityBg.color.copy(this.whiteColor).lerp(this.blackColor, 1 - transition);
    sustainabilityBg.transitionRatio = transition;
    sustainabilityBg.screenOffsetY = (-shiftY * 1.25) / Math.max(1, properties.viewportHeight);
  }

  dispose() {
    this.riveAnimationHarvesting?.cleanup();
    this.riveAnimationText?.cleanup();
  }
}

export const sustainabilitySection = new SustainabilitySectionController();

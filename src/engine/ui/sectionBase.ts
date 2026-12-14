import gsap from "gsap";
import { SplitText as GsapSplitText } from "gsap/SplitText";
import { scrollManager } from "../core/scrollManager";
import { Tween } from "../core/tween";

if (typeof window !== "undefined") {
  gsap.registerPlugin(GsapSplitText);
}

const trackedSplits: GsapSplitText[] = [];

export class SplitText extends GsapSplitText {
  constructor(target: gsap.DOMTarget, vars?: Parameters<typeof GsapSplitText.create>[1]) {
    super(target, vars);
    trackedSplits.push(this);
  }

  static override create(
    target: gsap.DOMTarget,
    vars?: Parameters<typeof GsapSplitText.create>[1]
  ): GsapSplitText {
    const inst = super.create(target, vars);
    trackedSplits.push(inst);
    return inst;
  }
}

export function revertAllSplitTexts() {
  for (let i = trackedSplits.length - 1; i >= 0; i--) {
    trackedSplits[i].revert();
  }
  trackedSplits.length = 0;
}

export { gsap };

export function resplitText(st?: SplitText | null) {
  (st as unknown as { split?: () => void } | null)?.split?.();
}

export const VIDEO_LIST = {
  MAIN_VIDEO_REEL: "https://player.vimeo.com/video/1174820580?h=5aaa6219d2",
};

export interface RouteRecord {
  path: string;
  title: string;
  dom: HTMLElement | null;
  target: Page | null;
  hasContentPreloaded: boolean;
}

export class Page {
  domContainer: HTMLElement | null = null;
  route: RouteRecord | null = null;
  isActive = false;
  hasInitialized = false;
  pageOpacity = 0;

  private _showPageTween: Tween<Page>;
  private _hidePageTween: Tween<Page>;

  constructor() {
    this._showPageTween = new Tween(this);
    this._hidePageTween = new Tween(this);
    const onUpdate = this._onPageTweenUpdate.bind(this);
    this._showPageTween.onUpdate = onUpdate;
    this._hidePageTween.onUpdate = onUpdate;
  }

  preInit() {}
  preInitContent() {}
  init() {}
  initContent() {}
  preShow() {}

  show(onComplete?: () => void) {
    this._showPageTween.kill();
    this._showPageTween.onComplete = onComplete;
    this._showPageTween.to(0.3, { pageOpacity: 1 });
  }

  hide(onComplete?: () => void) {
    this._hidePageTween.kill();
    this._hidePageTween.onComplete = onComplete;
    this._hidePageTween.to(0.2, { pageOpacity: 0 });
  }

  onHideComplete() {}

  private _onPageTweenUpdate() {
    if (this.domContainer) {
      this.domContainer.style.opacity = String(this.pageOpacity);
    }
  }

  resize(width: number, height: number) {
    void width;
    void height;
  }
  update(dt: number) {
    void dt;
  }
}

export class Section {
  domContainer!: HTMLElement;
  isActive = false;

  preInit(rootEl: HTMLElement, id: string) {
    const el = rootEl.querySelector<HTMLElement>("#" + id);
    if (!el) throw new Error(`Missing section #${id}`);
    this.domContainer = el;
  }

  init() {}
  resize(width: number, height: number) {
    void width;
    void height;
  }

  testVisibility() {
    const range = scrollManager.getDomRange(this.domContainer);
    this.isActive = range.isActive;
  }

  update(dt: number) {
    void dt;
    this.testVisibility();
    this.domContainer.style.visibility = this.isActive ? "visible" : "hidden";
  }
}

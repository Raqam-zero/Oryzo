import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { blurBox } from "../webgl/blur";
import { heroScene, heroSceneBase } from "../webgl/heroScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";
import { siteFooter } from "../ui/siteFooter";
import { siteHeader } from "../ui/siteHeader";
import { videoOverlay } from "../ui/videoOverlay";

class HeroSectionController extends Section {
  private _domInner!: HTMLElement;
  private _domTop!: HTMLElement;
  private _domTopTagline!: HTMLElement;
  private _domTopTaglineSplit!: SplitText;
  private _domLogoRef!: HTMLElement;
  private _domCopy!: HTMLElement;
  private _copySplit!: SplitText;
  private _domCard!: HTMLElement;
  private _domCardHeader!: HTMLElement;
  private _domCardHeaderSplit!: SplitText;
  private _domCardDesc!: HTMLElement;
  private _cardDescSplit!: SplitText;
  private _domVideoPlay: HTMLElement | null = null;
  private _domDashline!: HTMLElement;

  private _logoRefOffsetX = 0;
  private _logoRefOffsetY = 0;
  private _logoActiveScale = 1;
  private _logoActiveWidth = 1;
  private _logoActiveHeight = 1;
  private _cleanupFns: Array<() => void> = [];

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "hero");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domTop = c.querySelector("#hero-top")!;
    this._domTopTagline = c.querySelector("#hero-top-tagline")!;
    this._domTopTaglineSplit = SplitText.create(this._domTopTagline, {
      type: "words",
      autoSplit: false,
      mask: "words",
    });
    this._domLogoRef = c.querySelector("#hero-logo-ref")!;
    this._domCopy = c.querySelector("#hero-copy")!;
    this._copySplit = SplitText.create(this._domCopy, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domCard = c.querySelector("#hero-card")!;
    this._domVideoPlay = c.querySelector("#hero-video-wrapper");
    this._domCardHeader = this._domCard.querySelector("#hero-card-header")!;
    this._domCardHeaderSplit = SplitText.create(this._domCardHeader, {
      type: "lines",
      autoSplit: false,
      mask: "lines",
    });
    this._domCardDesc = this._domCard.querySelector("#hero-card-desc")!;
    this._cardDescSplit = SplitText.create(this._domCardDesc, {
      type: "lines",
      autoSplit: false,
      mask: "lines",
    });
    this._domDashline = this._domCard.querySelector(".o-dashline")!;

    if (this._domVideoPlay) {
      const onOver = () => videoOverlay.prefetch();
      const onClick = () => videoOverlay.initAndPlayVideo();
      this._domVideoPlay.addEventListener("pointerover", onOver);
      this._domVideoPlay.addEventListener("click", onClick);
      this._cleanupFns.push(() => {
        this._domVideoPlay?.removeEventListener("pointerover", onOver);
        this._domVideoPlay?.removeEventListener("click", onClick);
      });
    }
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    const logoRect = this._domLogoRef.getBoundingClientRect();
    this._logoActiveWidth = logoRect.width;
    this._logoActiveHeight = logoRect.height;
    const dataW = siteHeader.getLogoDataWidth();
    this._logoActiveScale = this._logoActiveWidth / Math.max(1, dataW);
    const topRect = this._domTop.getBoundingClientRect();
    this._logoRefOffsetX = logoRect.left - topRect.left;
    this._logoRefOffsetY = logoRect.top - topRect.top;

    resplitText(this._copySplit);
    for (let i = 0; i < this._copySplit.lines.length; i++) {
      (this._copySplit.lines[i] as HTMLElement).style.transform = "translateZ(0)";
    }

    const copyRect = this._domCopy.getBoundingClientRect();
    const u = heroSceneBase.sharedUniforms;
    u.u_blurRectRadius.value = copyRect.height * 0.75;
    u.u_blurRect.value.set(
      copyRect.left + copyRect.width * 0.5,
      copyRect.top + copyRect.height * 0.5,
      copyRect.width,
      copyRect.height * 1.5
    );

    resplitText(this._domCardHeaderSplit);
    resplitText(this._cardDescSplit);
  }

  override update(dt: number) {
    const mobile = properties.useMobileLayout;
    super.update(dt);

    const containerRange = scrollManager.getDomRange(this.domContainer);
    const innerRange = scrollManager.getDomRange(this._domInner);
    const cardRange = scrollManager.getDomRange(this._domCard);
    const copyRange = scrollManager.getDomRange(this._domCopy);

    const active = (heroScene.activeRatio = math.fit(
      containerRange.hideScreenOffset,
      -1,
      -0.5,
      1,
      0
    ));
    heroScene.isActive = active > 0;
    this.domContainer.style.visibility = active > 0 ? "visible" : "hidden";

    const st = properties.startTime;
    this.domContainer.style.setProperty("--active-ratio", String(active));

    if (heroScene.isActive) {
      const cardOffsetX = math.fit(st, 0.5, 1, -properties.paddingX, 0, ease.cubicOut);
      blurBox.anchor(cardRange);
      blurBox.x += cardOffsetX;
      blurBox.outline = 1;
      blurBox.y = cardRange.screenY - innerRange.screenY;
      blurBox.color.setStyle("#FFEDD6");

      const a = math.fit(active * 1.5, 0, 1, 0, 1) * math.fit(st, 0.5, 1.5, 0, 1);
      const b = math.fit(active * 1.5, 0.5, 1.5, 0, 1) * math.fit(st, 1, 2, 0, 1);
      blurBox.colorAlphaA = 0.15 * a;
      blurBox.colorAlphaB = 0.15 * b;
      blurBox.blurRadiusA = 0.08 * a;
      blurBox.blurRadiusB = 0.08 * b;
      blurBox.posB.set(cardRange.width, 0);

      const bu = heroSceneBase.sharedUniforms;
      bu.u_blurRatio.value = mobile ? 0 : active * math.fit(st, 0.5, 1, 0, 1);
      bu.u_blurColor.value.set("#546743");

      const topWords = this._domTopTaglineSplit.words;
      for (let i = 0; i < topWords.length; i++) {
        const rev = topWords.length > 1 ? 1 - i / (topWords.length - 1) : 0;
        const fwd = 1 - rev;
        const el = topWords[i] as HTMLElement;
        const y = math.fit(active, rev * 0.3, rev * 0.3 + 0.67, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y * -1}em, 0)`;
        el.style.opacity = String(math.fit(st, 0.5 + fwd * 0.2, 0.5 + 1 + fwd * 0.2, 0, 1));
      }

      const chars = this._copySplit.chars;
      for (let i = 0; i < chars.length; i++) {
        const rev = chars.length > 1 ? 1 - i / (chars.length - 1) : 0;
        const fwd = 1 - rev;
        const el = chars[i] as HTMLElement;
        const enterOp = math.fit(st, 0.5 + fwd * 0.2, 0.5 + 1 + fwd * 0.2, 0, 1);
        const exitT = math.fit(active, rev * 0.2, rev * 0.2 + 0.8, 1, 0);
        el.style.opacity = String(enterOp * (1 - exitT));
        el.style.filter = mobile ? "none" : `blur(${math.fit(exitT, 0.25, 0.75, 0, 0.3).toFixed(2)}em)`;
        el.style.transform = `translate3d(${math.fit(st, 0.5 + fwd * 0.2, 0.5 + 1 + fwd * 0.2, 1, 0, ease.cubicOut)}em,0,0)`;
      }

      const copyLines = this._copySplit.lines;
      for (let i = 0; i < copyLines.length; i++) {
        const rev = copyLines.length > 1 ? 1 - i / (copyLines.length - 1) : 0;
        const el = copyLines[i] as HTMLElement;
        const t = math.fit(active, rev * 0.2, rev * 0.2 + 0.8, 1, 0, ease.cubicOut);
        el.style.transform = mobile
          ? `translate3d(0,${t * -2}em, 0)`
          : `translate3d(${t * 2}em, 0, 0)`;
      }

      const cardHdrLines = this._domCardHeaderSplit.lines;
      for (let i = 0; i < cardHdrLines.length; i++) {
        const p = cardHdrLines.length > 1 ? i / (cardHdrLines.length - 1) : 0;
        const el = cardHdrLines[i] as HTMLElement;
        const parent = el.parentNode as HTMLElement;
        const x = math.fit(st, 0.5 + p * 0.2, 0.5 + 1 + p * 0.2, -1, 0, ease.cubicOut);
        const y = math.fit(active, p * 0.2, p * 0.2 + 0.8, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y}em, 0)`;
        if (parent) {
          parent.style.transform = `translate3d(${x}em,0,0)`;
          parent.style.opacity = String(math.fit(st, 0.5 + p * 0.2, 0.5 + 1 + p * 0.2, 0, 1));
        }
      }

      const descLines = this._cardDescSplit.lines;
      for (let i = 0; i < descLines.length; i++) {
        const p = descLines.length > 1 ? i / (descLines.length - 1) : 0;
        const el = descLines[i] as HTMLElement;
        const parent = el.parentNode as HTMLElement;
        const x = math.fit(st, 0.5 + p * 0.2, 0.5 + 1 + p * 0.2, -1, 0, ease.cubicOut);
        const y = math.fit(active, p * 0.2, p * 0.2 + 0.8, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y}em, 0)`;
        if (parent) {
          parent.style.transform = `translate3d(${x}em,0,0)`;
          parent.style.opacity = String(math.fit(st, 0.5 + p * 0.2, 0.5 + 1 + p * 0.2, 0, 1));
        }
      }

      this._domDashline.style.transform = `translate3d(${cardOffsetX}px,0,0)`;
      this._domDashline.style.width = `${math.fit(active * math.fit(st, 0.5, 1, 0, 1), 0, 1, 0, 100, ease.cubicOut)}%`;

      if (this._domVideoPlay) {
        this._domVideoPlay.style.opacity = String(
          math.fit(st, 0.5, 1, 0, 1) * math.fit(active, 0, 0.5, 0, 1)
        );
        const playShift =
          Math.max(
            math.fit(st, 0.5, 1, 1, 0, ease.cubicOut),
            math.fit(active, 0, 0.5, 1, 0, ease.cubicOut)
          ) *
          properties.paddingX *
          0.5;
        this._domVideoPlay.style.transform = `translate3d(${playShift}px,0,0)`;
      }

      if (mobile) {
        siteFooter.setScroll("right", 0, active);
      } else {
        siteFooter.setScroll("left", copyRange.screenX - properties.paddingX, active);
      }
    }

    const logoInX = math.fit(st, 0.5, 1, -properties.paddingX, 0, ease.cubicOut);
    const logoOp = math.fit(st, 0.5, 1, 0, 1);
    siteHeader.setLogoTransform(
      math.fit(active, 0, 0.5, 1 / this._logoActiveScale, 1, ease.cubicInOut),
      math.fit(active, 0, 0.5, 0, this._logoRefOffsetX, ease.cubicInOut) + logoInX,
      math.fit(active, 0, 0.5, 0, this._logoRefOffsetY, ease.cubicInOut),
      logoOp,
      this._logoActiveWidth,
      this._logoActiveHeight
    );

    scrollManager.isBtn = active > 0.99;
  }
}

export const heroSection = new HeroSectionController();

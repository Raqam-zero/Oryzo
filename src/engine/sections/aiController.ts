import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { handScene } from "../webgl/handScene";
import { postprocessing } from "../webgl/postprocessing";
import { resplitText, Section, SplitText } from "../ui/sectionBase";

class AiSectionController extends Section {
  private _domPre!: HTMLElement;
  private _domPreText1!: HTMLElement;
  private _domPreText2!: HTMLElement;
  private _domPreText1Split!: SplitText;
  private _domPreText2Split!: SplitText;
  private _domHeader!: HTMLElement;
  private _domTitle!: HTMLElement;
  private _domTitleSplit!: SplitText;
  private _domTagline!: HTMLElement;
  private _domTaglineSplit!: SplitText;
  private _domInstruction!: HTMLElement;
  private _domInstructionIcon!: SVGElement;
  private _domInstructionDashline!: HTMLElement;
  private _domInstructionText!: HTMLElement;
  private _domInstructionTextSplit!: SplitText;
  private _domDesc!: HTMLElement;
  private _domDescSplit!: SplitText;
  private _domDisclaimerWrapper!: HTMLElement;
  private _domDisclaimer!: HTMLElement;
  private _domDisclaimerDashline!: HTMLElement;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "ai");
    const c = this.domContainer;
    this._domPre = c.querySelector("#ai-pre")!;
    this._domPreText1 = this._domPre.querySelector("h2")!;
    this._domPreText2 = this._domPre.querySelector(".body1")!;
    this._domPreText1Split = SplitText.create(this._domPreText1, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domPreText2Split = SplitText.create(this._domPreText2, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domHeader = c.querySelector("#ai-header")!;
    this._domTitle = c.querySelector("#ai-title")!;
    this._domTitleSplit = SplitText.create(this._domTitle, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domTagline = c.querySelector("#ai-tagline")!;
    this._domTaglineSplit = SplitText.create(this._domTagline, {
      type: "chars",
      autoSplit: false,
      mask: "chars",
    });
    this._domInstruction = c.querySelector("#ai-instruction")!;
    this._domInstructionIcon = this._domInstruction.querySelector("svg")!;
    this._domInstructionDashline = this._domInstruction.querySelector(".o-dashline")!;
    this._domInstructionText = c.querySelector("#ai-instruction-text")!;
    this._domInstructionTextSplit = SplitText.create(this._domInstructionText, {
      type: "chars",
      autoSplit: false,
      mask: "chars",
    });
    this._domDesc = c.querySelector("#ai-desc")!;
    this._domDescSplit = SplitText.create(this._domDesc, {
      type: "lines",
      autoSplit: false,
      mask: "lines",
    });
    this._domDisclaimerWrapper = c.querySelector("#ai-disclaimer-wrapper")!;
    this._domDisclaimer = this._domDisclaimerWrapper.querySelector("#ai-disclaimer")!;
    this._domDisclaimerDashline = this._domDisclaimerWrapper.querySelector(".o-dashline")!;
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    resplitText(this._domPreText1Split);
    resplitText(this._domPreText2Split);
    resplitText(this._domTitleSplit);
    resplitText(this._domTaglineSplit);
    resplitText(this._domInstructionTextSplit);
    resplitText(this._domDescSplit);
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const s = scrollManager.getDomRange(this.domContainer).showScreenOffset;
    const visible = s > 0.5 && s < 9;
    this.domContainer.style.visibility = visible ? "visible" : "hidden";

    const preIn = math.fit(s, 0.5, 1.25, 0, 1);
    const preOut = math.fit(s, 2.75, 3.5, 0, 1);
    this._domPre.style.visibility = preIn * (1 - preOut) > 0 ? "visible" : "hidden";

    if (visible) {
      const c1 = this._domPreText1Split.chars;
      for (let i = 0; i < c1.length; i++) {
        const rev = c1.length > 1 ? 1 - i / (c1.length - 1) : 0;
        (c1[i] as HTMLElement).style.opacity = String(
          math.fit(preIn, rev * 0.3, rev * 0.3 + 0.6, 0, 1) *
            math.fit(preOut, rev * 0.3, rev * 0.3 + 0.6, 1, 0)
        );
      }

      const c2 = this._domPreText2Split.chars;
      for (let i = 0; i < c2.length; i++) {
        const p = c2.length > 1 ? i / (c2.length - 1) : 0;
        (c2[i] as HTMLElement).style.opacity = String(
          math.fit(preIn, p * 0.3, p * 0.3 + 0.6, 0, 1) *
            math.fit(preOut, p * 0.3, p * 0.3 + 0.6, 1, 0)
        );
      }

      const shift =
        math.fit(s, 0.5, 2, -1, 0, ease.cubicOut) + math.fit(s, 2, 3.5, 0, 1, ease.cubicIn);
      if (mobile) {
        this._domPreText1.style.transform = `translate3d(${shift * -1}em, 0, 0)`;
        this._domPreText2.style.transform = `translate3d(${shift}em, 0, 0)`;
      } else {
        this._domPreText1.style.transform = `translate3d(0, ${shift}em, 0)`;
        this._domPreText2.style.transform = `translate3d(0, ${shift * -1}em, 0)`;
      }
    }

    const hdrIn = math.fit(s, 3.5, 5, 0, 1);
    const hdrOut = math.fit(s, 7.5, 8, 0, 1);
    this._domHeader.style.visibility = hdrIn * (1 - hdrOut) > 0 ? "visible" : "hidden";

    if (visible) {
      const tChars = this._domTitleSplit.chars;
      for (let i = 0; i < tChars.length; i++) {
        const p = tChars.length > 1 ? i / (tChars.length - 1) : 0;
        const ch = tChars[i] as HTMLElement;
        if (i === tChars.length - 1) {
          ch.style.transform = `scale(${math.fit(hdrIn, 0.6, 1, 0, 1, ease.backOut)})`;
        } else {
          ch.style.transform = `translate3d(${math.fit(hdrIn, p * 0.3, p * 0.3 + 0.6, 0.25, 0, ease.expoOut)}ex, 0, 0)`;
        }
        ch.style.opacity = String(
          math.fit(hdrIn, p * 0.3, p * 0.3 + 0.4, 0, 1, ease.expoOut) *
            math.fit(hdrOut, p * 0.2, p * 0.2 + 0.8, 1, 0)
        );
        ch.style.filter = mobile
          ? "none"
          : `blur(${math.fit(hdrIn, p * 0.3, p * 0.3 + 0.4, 0.1, 0, ease.expoOut)}em)`;
      }

      const tagChars = this._domTaglineSplit.chars;
      for (let i = 0; i < tagChars.length; i++) {
        const p = tagChars.length > 1 ? i / (tagChars.length - 1) : 0;
        const ch = tagChars[i] as HTMLElement;
        ch.style.transform = `translate3d(0,${math.fit(hdrIn, p * 0.2 + 0.1, p * 0.2 + 0.7, 1, 0, ease.expoOut)}em, 0)`;
      }
    }

    const instIn = math.fit(s, 5.5, 6, 0, 1);
    const instOut = math.fit(s, 7.5, 8, 0, 1);
    const instAlpha = instIn * (1 - instOut);
    this._domInstruction.style.visibility = instAlpha > 0 ? "visible" : "hidden";

    if (visible) {
      const wave = properties.time * 3;
      this._domInstructionIcon.style.transform = `translate3d(${Math.sin(wave) * 50}%,${Math.cos(wave * 2 + Math.PI * 0.5) * 5}%, 0) rotate(${Math.cos(wave) * -6}deg)`;
      this._domInstructionIcon.style.opacity = String(instAlpha);
      this._domInstructionDashline.style.width = `${math.fit(instAlpha, 0, 0.75, 0, 100, ease.cubicOut)}%`;

      const iChars = this._domInstructionTextSplit.chars;
      for (let i = 0; i < iChars.length; i++) {
        const p = iChars.length > 1 ? i / (iChars.length - 1) : 0;
        const y = math.fit(instIn, p * 0.4, p * 0.4 + 0.6, 1, 0, ease.expoOut);
        (iChars[i] as HTMLElement).style.transform = `translate3d(0,${y}em, 0)`;
      }
      this._domInstructionText.style.opacity = String(1 - instOut);
      this._domInstructionText.style.transform = `translate3d(${math.fit(instOut, 0, 1, 0, -3.3, ease.cubicOut)}em,0, 0)`;
    }

    const descIn = math.fit(s, 4.5, 5.5, 0, 1);
    const descOut = math.fit(s, 7.5, 8.5, 0, 1);
    this._domDesc.style.visibility = descIn * (1 - descOut) > 0 ? "visible" : "hidden";

    if (visible) {
      const dLines = this._domDescSplit.lines;
      for (let i = 0; i < dLines.length; i++) {
        const p = dLines.length > 1 ? i / (dLines.length - 1) : 0;
        const rev = 1 - p;
        const xPct = math.fit(descOut, rev * 0.2, rev * 0.2 + 0.8, 0, mobile ? -100 : 80, ease.sineOut);
        const yEm = math.fit(descIn, p * 0.2, p * 0.2 + 0.8, 1, 0, ease.expoOut);
        (dLines[i] as HTMLElement).style.transform = `translate3d(${xPct}%,${yEm}em, 0)`;
      }
    }

    const discIn = math.fit(s, 1, 2, 0, 1);
    const discOut = math.fit(s, 8, 9, 0, 1);
    const discAlpha = discIn * (1 - discOut);
    this._domDisclaimerWrapper.style.visibility = discAlpha > 0 ? "visible" : "hidden";

    if (visible) {
      this._domDisclaimerDashline.style.width = `${math.fit(discAlpha, 0, 0.75, 0, 100, ease.cubicOut)}%`;
      this._domDisclaimer.style.opacity = String(discAlpha);
    }

    handScene.animationRatio = math.fit(s, 0, 5.5, 0, 1);
    const activePulse = math.fit(s, 5.5, 6, 0, 1) * math.fit(s, 7.5, 8, 1, 0);
    handScene.fingersActiveRatio = activePulse;
    handScene.handOpacity = math.fit(s, 8, 9, 1, 0);
    handScene.isActive = this.isActive || handScene.animationRatio === 0 || handScene.handOpacity > 0;
    handScene.highlightRatio = activePulse;
    postprocessing.appleEfx.amount = activePulse;
  }
}

export const aiSection = new AiSectionController();

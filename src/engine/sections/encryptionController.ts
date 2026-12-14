import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { blurBox } from "../webgl/blur";
import { tableScene } from "../webgl/tableScene";
import { resplitText, Section, SplitText } from "../ui/sectionBase";

const DEFAULT_INPUT_VALUE = "ORYZO";

class EncryptionSectionController extends Section {
  prevShowScreenOffset = 0;
  needsInputReset = false;
  msdfMessage = DEFAULT_INPUT_VALUE;

  private _domInner!: HTMLElement;
  private _domTagline!: HTMLElement;
  private _domTaglineSplit!: SplitText;
  private _domTitle!: HTMLElement;
  private _domTitleSplit!: SplitText;
  private _domDesc!: HTMLElement;
  private _domDescSplit!: SplitText;
  private _domField!: HTMLElement;
  private _domFieldLines!: NodeListOf<HTMLElement>;
  private _domFieldInput!: HTMLInputElement;
  private _domFlipBtn!: HTMLElement;
  private _cleanupFns: Array<() => void> = [];

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "encryption");
    const c = this.domContainer;
    this._domInner = c.querySelector(".section__inner")!;
    this._domTagline = c.querySelector("#encryption-tagline")!;
    this._domTaglineSplit = SplitText.create(this._domTagline, {
      type: "words",
      autoSplit: false,
      mask: "words",
    });
    this._domTitle = c.querySelector("#encryption-title")!;
    this._domTitleSplit = SplitText.create(this._domTitle, {
      type: "lines,chars",
      autoSplit: false,
    });
    this._domDesc = c.querySelector("#encryption-desc")!;
    this._domDescSplit = SplitText.create(this._domDesc, {
      type: "lines",
      autoSplit: false,
      mask: "lines",
    });
    this._domField = c.querySelector("#encryption-field")!;
    this._domFieldLines = this._domField.querySelectorAll(".encryption-field-line");
    this._domFieldInput = c.querySelector("#encryption-field-input")!;
    this._domFlipBtn = c.querySelector("#encryption-field-flip-btn")!;

    this.msdfMessage = this._domFieldInput.value || DEFAULT_INPUT_VALUE;

    const onInput = (e: Event) => this.handleEncryptionFieldInputChange(e);
    const onFocus = () => {
      if (!tableScene.isFlipped) tableScene.flipCoaster();
      this._domFieldInput.select();
    };
    const onFlipSignal = () => {
      this._domFlipBtn.classList.toggle("is-active", !tableScene.isFlipped);
    };
    const onFlipClick = () => {
      tableScene.flipCoaster();
    };

    this._domFieldInput.addEventListener("input", onInput);
    this._domFieldInput.addEventListener("focus", onFocus);
    tableScene.onFlipped.add(onFlipSignal);
    this._domFlipBtn.addEventListener("click", onFlipClick);

    this._cleanupFns.push(() => {
      this._domFieldInput.removeEventListener("input", onInput);
      this._domFieldInput.removeEventListener("focus", onFocus);
      tableScene.onFlipped.remove(onFlipSignal);
      this._domFlipBtn.removeEventListener("click", onFlipClick);
    });
  }

  override init() {
    super.init();
    this.updateMsdfMessage(this.msdfMessage);
  }

  handleEncryptionFieldInputChange(e: Event) {
    this.needsInputReset = true;
    this.updateMsdfMessage((e.target as HTMLInputElement).value);
  }

  updateMsdfMessage(msg: string) {
    this.msdfMessage = msg.toUpperCase();
    tableScene.updateMsdfMessage(this.msdfMessage);
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
    resplitText(this._domTaglineSplit);
    resplitText(this._domTitleSplit);
    resplitText(this._domDescSplit);
  }

  override update(dt: number) {
    super.update(dt);
    const mobile = properties.useMobileLayout;
    const containerRange = scrollManager.getDomRange(this.domContainer);
    const innerRange = scrollManager.getDomRange(this._domInner);
    const s = containerRange.showScreenOffset;
    const fieldRange = scrollManager.getDomRange(this._domField);

    const inT = math.fit(s, 0.5, 1, 0, 1);
    const outT = math.fit(s, 2, 3, 0, 1);
    const visible = inT * (1 - outT) > 0;
    this.domContainer.style.visibility = visible ? "visible" : "hidden";

    if (s < -0.25 && this.prevShowScreenOffset > s && this.needsInputReset) {
      this.needsInputReset = false;
      this._domFieldInput.value = DEFAULT_INPUT_VALUE;
      this.updateMsdfMessage(DEFAULT_INPUT_VALUE);
    }

    if (visible) {
      const words = this._domTaglineSplit.words;
      for (let i = 0; i < words.length; i++) {
        const p = words.length > 1 ? i / (words.length - 1) : 0;
        const el = words[i] as HTMLElement;
        const y = math.fit(inT, p * 0.15, 0.45 + p * 0.15, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y}em, 0)`;
        el.style.opacity = String(math.fit(outT, p * 0.15, p * 0.15 + 0.4, 1, 0));
      }

      const chars = this._domTitleSplit.chars;
      for (let i = 0; i < chars.length; i++) {
        const p = chars.length > 1 ? i / (chars.length - 1) : 0;
        const el = chars[i] as HTMLElement;
        el.style.filter = mobile
          ? "none"
          : `blur(${math.fit(inT, 0.15 + p * 0.3, p * 0.3 + 0.7, 0.3, 0).toFixed(2)}em)`;
        el.style.opacity = String(
          math.fit(inT, p * 0.3, p * 0.3 + 0.6, 0, 1, ease.cubicOut) *
            math.fit(outT, p * 0.2, p * 0.2 + 0.8, 1, 0)
        );
      }

      const lines = this._domDescSplit.lines;
      for (let i = 0; i < lines.length; i++) {
        const p = lines.length > 1 ? i / (lines.length - 1) : 0;
        const el = lines[i] as HTMLElement;
        const y = math.fit(inT, 0.4 + p * 0.3, 0.7 + p * 0.3, 1, 0, ease.cubicOut);
        el.style.transform = `translate3d(0,${y * 1.2}em, 0)`;
        el.style.opacity = String(math.fit(outT, p * 0.3, p * 0.3 + 0.6, 1, 0));
      }

      const fieldIn = math.fit(inT, 0.2, 1, 0, 1);
      const fieldOut = math.fit(outT, 0.2, 1, 0, 1);
      for (let i = 0; i < this._domFieldLines.length; i++) {
        const style = this._domFieldLines[i].style;
        const val = `${math.fit(fieldIn, 0, 1, 0, 100, ease.cubicOut)}%`;
        if (i % 2) style.height = val;
        else style.width = val;
      }

      this._domFieldInput.style.opacity = String(math.fit(fieldIn, 0.5, 1, 0, 1));
      this._domField.style.opacity = String(1 - fieldOut);

      blurBox.anchor(fieldRange);
      blurBox.y = fieldRange.screenY - innerRange.screenY;
      blurBox.color.setStyle("#687952");
      blurBox.posB.y = fieldRange.height;
      blurBox.colorAlphaA = 0.15 * fieldIn * (1 - fieldOut);
      blurBox.colorAlphaB = 0;
      blurBox.blurRadiusA = 0.02 * fieldIn * (1 - fieldOut);
      blurBox.blurRadiusB = 0;

      this._domFlipBtn.style.opacity = String(
        math.fit(inT, 0.5, 1, 0, 1) * math.fit(outT, 0.5, 1, 1, 0)
      );
    }

    let anim = tableScene.animation;
    anim = math.fit(s, -1, 0, anim, 7);
    anim = math.fit(s, 0, 1, anim, 8);
    tableScene.animation = anim;
    this.prevShowScreenOffset = s;
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
  }
}

export const encryptionSection = new EncryptionSectionController();

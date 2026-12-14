import { scrollManager } from "../core/scrollManager";
import { blurBox } from "../webgl/blur";
import { Section } from "../ui/sectionBase";

class OpenWeightSectionController extends Section {
  private _domBibtex!: HTMLElement;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "open-weight");
    this._domBibtex = this.domContainer.querySelector("#open-weight-bibtex")!;
  }

  override init() {
    super.init();
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
  }

  override update(dt: number) {
    super.update(dt);
    const r = scrollManager.getDomRange(this._domBibtex);
    if (r.isActive) {
      blurBox.anchor(r);
      blurBox.color.setStyle("#ffedd7");
      blurBox.posB.y = r.height;
      blurBox.colorAlphaA = 0.02;
      blurBox.colorAlphaB = 0.02;
      blurBox.blurRadiusA = 0.05;
      blurBox.blurRadiusB = 0;
    }
  }
}

export const openWeightSection = new OpenWeightSectionController();

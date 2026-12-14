import { blurBox } from "../webgl/blur";
import { Page } from "./sectionBase";
import { siteFooter } from "./siteFooter";
import { siteHeader } from "./siteHeader";
import { aiSection } from "../sections/aiController";
import { encryptionSection } from "../sections/encryptionController";
import { featuresSection } from "../sections/featuresController";
import { footerSection } from "../sections/footerController";
import { gripSection } from "../sections/gripController";
import { heroSection } from "../sections/heroController";
import { openWeightSection } from "../sections/openWeightController";
import { productSection } from "../sections/productController";
import { socialContentSection } from "../sections/socialContentController";
import { sustainabilitySection } from "../sections/sustainabilityController";
import { testimoniesSection } from "../sections/testimoniesController";
import { wearableGallery, wearableSection } from "../sections/wearableController";

class HomePageController extends Page {
  path = "";
  id = "home";
  private _hasShown = false;

  override preInit() {
    const el = this.domContainer;
    if (!el) return;
    this._hasShown = false;
    heroSection.preInit(el);
    aiSection.preInit(el);
    wearableSection.preInit(el);
    featuresSection.preInit(el);
    encryptionSection.preInit(el);
    gripSection.preInit(el);
    sustainabilitySection.preInit(el);
    testimoniesSection.preInit(el);
    socialContentSection.preInit(el);
    productSection.preInit(el);
    openWeightSection.preInit(el);
    footerSection.preInit(el);
  }

  override init() {
    heroSection.init();
    aiSection.init();
    wearableSection.init();
    featuresSection.init();
    encryptionSection.init();
    gripSection.init();
    sustainabilitySection.init();
    testimoniesSection.init();
    socialContentSection.init();
    productSection.init();
    openWeightSection.init();
    footerSection.init();
  }

  override resize(width: number, height: number) {
    heroSection.resize(width, height);
    aiSection.resize(width, height);
    wearableSection.resize(width, height);
    featuresSection.resize(width, height);
    encryptionSection.resize(width, height);
    gripSection.resize(width, height);
    sustainabilitySection.resize(width, height);
    testimoniesSection.resize(width, height);
    socialContentSection.resize(width, height);
    productSection.resize(width, height);
    openWeightSection.resize(width, height);
    footerSection.resize(width, height);
  }

  override preShow() {
    if (!this._hasShown) {
      this._hasShown = true;
      wearableGallery.start();
    }
  }

  override update(dt: number) {
    siteHeader.changeNav("hero");
    siteHeader.setTheme("dark");
    siteFooter.setScroll("left", 0, 0);
    siteFooter.setTheme("dark");

    heroSection.update(dt);
    aiSection.update(dt);
    wearableSection.update(dt);
    featuresSection.update(dt);
    encryptionSection.update(dt);
    gripSection.update(dt);
    sustainabilitySection.update(dt);
    testimoniesSection.update(dt);
    socialContentSection.update(dt);
    productSection.update(dt);
    openWeightSection.update(dt);
    footerSection.update(dt);
  }

  dispose() {
    heroSection.dispose();
    wearableSection.dispose();
    encryptionSection.dispose();
    gripSection.dispose();
    sustainabilitySection.dispose();
    productSection.dispose();
    footerSection.dispose();
    this.isActive = false;
    this.hasInitialized = false;
    this._hasShown = false;
    this.pageOpacity = 0;
    if (this.domContainer) {
      this.domContainer.style.opacity = "0";
    }
  }
}

export const homePage = new HomePageController();

class PagesManagerController {
  domContainer: HTMLElement | null = null;
  scrollTargetPage: Page | null = null;

  preInit() {
    this.domContainer = document.getElementById("pages-container");
    homePage.domContainer = document.querySelector<HTMLElement>(".page");
    if (homePage.domContainer) {
      homePage.domContainer.style.opacity = "0";
    }
    this.scrollTargetPage = homePage;
    homePage.preInit();
  }

  init() {
    if (!homePage.hasInitialized) {
      homePage.init();
      homePage.hasInitialized = true;
    }
  }

  resize(width: number, height: number) {
    if (homePage.isActive) {
      homePage.resize(width, height);
    }
  }

  start(width: number, height: number) {
    homePage.isActive = true;
    this.scrollTargetPage = homePage;
    homePage.preShow();
    homePage.resize(width, height);
    homePage.update(0);
    homePage.show();
  }

  update(dt: number) {
    blurBox.reset();
    if (homePage.isActive) {
      homePage.update(dt);
    }
  }

  dispose() {
    homePage.dispose();
  }
}

export const pagesManager = new PagesManagerController();

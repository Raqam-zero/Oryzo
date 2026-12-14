import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { letterFlippers } from "./letterFlippers";
import { preloader } from "./preloader";
import { siteFooter } from "./siteFooter";
import { siteHeader } from "./siteHeader";
import { videoOverlay } from "./videoOverlay";

class UIController {
  preInit() {
    document.documentElement.classList.add("is-ready");
    preloader.preInit();
    siteHeader.preInit();
    siteFooter.preInit();
    videoOverlay.preInit();

    if (settings.HIDE_UI) {
      const uiEl = document.getElementById("ui");
      if (uiEl) {
        uiEl.classList.add("is-hidden");
        uiEl.style.opacity = "0";
        uiEl.style.display = "none";
      }
    }
  }

  preload(onInit: () => void, onStart: () => void) {
    preloader.show(onInit, onStart);
  }

  init() {
    siteHeader.init();
    siteFooter.init();
    videoOverlay.init();
    document.querySelectorAll<HTMLElement>(".is-flipper").forEach((el) => {
      const targets = el.querySelectorAll(".is-flipper-target");
      letterFlippers.add(el, targets.length > 0 ? targets : [el]);
    });
  }

  start() {
    preloader.hide();
  }

  resize(width: number, height: number) {
    document.documentElement.style.setProperty("--vh", `${properties.viewportHeight * 0.01}px`);
    preloader.resize(width, height);
    siteHeader.resize(width, height);
    siteFooter.resize(width, height);
    videoOverlay.resize();
  }

  update(dt: number) {
    preloader.update(dt);
    siteHeader.update(dt);
    siteFooter.update(dt);
    videoOverlay.update(dt);
    letterFlippers.update(dt);
  }

  dispose() {
    letterFlippers.dispose();
    siteHeader.dispose();
    videoOverlay.dispose();
  }
}

export const ui = new UIController();

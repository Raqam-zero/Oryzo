import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";

class SiteHeaderController {
  isActive = true;
  isLogoVisible = false;
  isMenuActive = false;
  navIndex = 0;

  private _domContainer: HTMLElement | null = null;
  private _domLogo: HTMLElement | null = null;
  private _domLogoSvg: HTMLElement | null = null;
  private _domNav: HTMLElement | null = null;
  private _domNavLine: HTMLElement | null = null;
  private _domNavItemList: NodeListOf<HTMLLIElement> | null = null;
  private _domBlocker: HTMLElement | null = null;
  private _domMobileMenuBtn: HTMLElement | null = null;
  private _mobileNavItemList: NodeListOf<HTMLAnchorElement> | null = null;

  private _navOffsetXList: number[] = [];
  private _navWidthList: number[] = [];
  private _navItemIdIndexMap: Record<string, number> = {};
  private _navLeft = 0;
  private _navLeftTarget = 0;
  private _navRight = 0;
  private _navRightTarget = 0;
  private _prevNavIndex = -1;
  private _theme: "dark" | "light" = "dark";
  private _cleanupFns: Array<() => void> = [];

  preInit() {
    this._domContainer = document.getElementById("site-header");
    if (!this._domContainer) return;

    this._domLogo = this._domContainer.querySelector("#site-header-logo");
    this._domLogoSvg = this._domLogo?.querySelector("div") ?? null;
    this._domNav = this._domContainer.querySelector("#site-header-nav");
    this._domNavLine = this._domContainer.querySelector("#site-header-line");
    this._domNavItemList = this._domNav?.querySelectorAll("li") ?? null;
    this._domBlocker = this._domContainer.querySelector("#site-header-blocker");
    this._domMobileMenuBtn = this._domContainer.querySelector("#site-header-mobile-btn");
    this._mobileNavItemList = this._domContainer.querySelectorAll("#site-header-mobile-menu ul a");

    if (this._domNavItemList) {
      for (let i = 0; i < this._domNavItemList.length; i++) {
        const id = this._domNavItemList[i].dataset.id;
        if (id) this._navItemIdIndexMap[id] = i;
        const link = this._domNavItemList[i].querySelector("a");
        if (link) {
          const onClick = (e: MouseEvent) => {
            const href = link.getAttribute("href");
            if (href && href.startsWith("#")) {
              e.preventDefault();
              scrollManager.scrollTo(href.slice(1));
            }
          };
          link.addEventListener("click", onClick);
          this._cleanupFns.push(() => link.removeEventListener("click", onClick));
        }
      }
    }

    if (this._mobileNavItemList) {
      for (let i = 0; i < this._mobileNavItemList.length; i++) {
        const a = this._mobileNavItemList[i];
        const onClick = (e: MouseEvent) => {
          this.setMobileMenu(false);
          const href = a.getAttribute("href");
          if (href && href.startsWith("#")) {
            e.preventDefault();
            scrollManager.scrollTo(href.slice(1));
          }
        };
        a.addEventListener("click", onClick);
        this._cleanupFns.push(() => a.removeEventListener("click", onClick));
      }
    }

    if (this._domBlocker) {
      const onBlockerClick = () => this.setMobileMenu(false);
      this._domBlocker.addEventListener("click", onBlockerClick);
      this._cleanupFns.push(() => this._domBlocker?.removeEventListener("click", onBlockerClick));
    }

    if (this._domMobileMenuBtn) {
      const onBtnClick = () => this.setMobileMenu(!this.isMenuActive);
      this._domMobileMenuBtn.addEventListener("click", onBtnClick);
      this._cleanupFns.push(() => this._domMobileMenuBtn?.removeEventListener("click", onBtnClick));
    }

    if (this._domLogo) {
      const logoLink = this._domLogo.querySelector("a");
      if (logoLink) {
        const onLogoClick = (e: MouseEvent) => {
          e.preventDefault();
          scrollManager.scrollToPixel(0);
        };
        logoLink.addEventListener("click", onLogoClick);
        this._cleanupFns.push(() => logoLink.removeEventListener("click", onLogoClick));
      }
    }
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
  }

  setMobileMenu(active: boolean) {
    this._domContainer?.classList.toggle("is-menu-active", active);
    this.isMenuActive = active;
  }

  init() {}

  setTheme(theme: "dark" | "light") {
    this._theme = theme;
  }

  resize(width: number, height: number) {
    void width;
    void height;
    if (!this._domNav || !this._domNavItemList) return;
    const navLeft = this._domNav.getBoundingClientRect().left;
    for (let i = 0; i < this._domNavItemList.length; i++) {
      const rect = this._domNavItemList[i].getBoundingClientRect();
      this._navOffsetXList[i] = rect.left - navLeft;
      this._navWidthList[i] = rect.width;
    }
    this._navLeft = this._navLeftTarget = this._navOffsetXList[this.navIndex] ?? 0;
    this._navRight = this._navRightTarget =
      (this._navOffsetXList[this.navIndex] ?? 0) + (this._navWidthList[this.navIndex] ?? 0);
    this.syncNavLine();
  }

  setLogoTransform(
    scale: number,
    x: number,
    y: number,
    opacity: number,
    width: number,
    height: number
  ) {
    if (this._domLogoSvg) {
      this._domLogoSvg.style.width = `${width}px`;
      this._domLogoSvg.style.height = `${height}px`;
    }
    if (this._domLogo) {
      this._domLogo.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      this._domLogo.style.opacity = String(opacity);
    }
  }

  getLogoDataWidth(): number {
    return parseFloat(this._domLogo?.dataset.width ?? "1");
  }

  changeNav(id: string) {
    if (this._navItemIdIndexMap[id] !== undefined) {
      this.navIndex = this._navItemIdIndexMap[id];
    }
  }

  syncNavLine() {
    if (!this._domNavLine) return;
    this._domNavLine.style.transform = `translateX(${this._navLeft}px)`;
    this._domNavLine.style.width = `${this._navRight - this._navLeft}px`;
  }

  update(dt: number) {
    if (this._domNavItemList && this._prevNavIndex !== this.navIndex) {
      this._prevNavIndex = this.navIndex;
      this._navLeftTarget = this._navOffsetXList[this.navIndex] ?? 0;
      this._navRightTarget = this._navLeftTarget + (this._navWidthList[this.navIndex] ?? 0);
      for (let i = 0; i < this._domNavItemList.length; i++) {
        this._domNavItemList[i].classList.toggle("is-active", i === this.navIndex);
      }
    }

    if (this._navLeft !== this._navLeftTarget || this._navRight !== this._navRightTarget) {
      const k = 1 - Math.exp(-dt * 10);
      this._navLeft = math.mix(this._navLeft, this._navLeftTarget, k);
      this._navRight = math.mix(this._navRight, this._navRightTarget, k);
      if (Math.abs(this._navLeft - this._navLeftTarget) < 0.05) {
        this._navLeft = this._navLeftTarget;
      }
      if (Math.abs(this._navRight - this._navRightTarget) < 0.05) {
        this._navRight = this._navRightTarget;
      }
      this.syncNavLine();
    }

    if (this.isMenuActive && this._mobileNavItemList) {
      for (let i = 0; i < this._mobileNavItemList.length; i++) {
        this._mobileNavItemList[i].classList.toggle("is-active", i === this.navIndex);
      }
    }

    const st = properties.startTime;
    if (properties.useMobileLayout) {
      if (this._domMobileMenuBtn) {
        this._domMobileMenuBtn.style.visibility = st > 0.5 ? "visible" : "hidden";
        this._domMobileMenuBtn.style.opacity = String(math.saturate(st));
      }
    } else {
      if (this._domMobileMenuBtn) {
        this._domMobileMenuBtn.style.visibility = "visible";
        this._domMobileMenuBtn.style.opacity = "1";
      }
      const padX = properties.paddingX;
      const btnPad = math.fit(scrollManager.btnRatio, 0, 1, 14, 60);
      const extra = padX * 0.2;
      const navOffset = padX - Math.max(padX, btnPad + extra);
      if (this._domNav) {
        this._domNav.style.transform = `translate3d(${navOffset}px,0,0)`;
      }
      if (this._domNavItemList) {
        const count = this._domNavItemList.length;
        for (let i = 0; i < count; i++) {
          const p = count > 1 ? i / (count - 1) : 0;
          const v = math.fit(st - 0.5, p * 0.3, p * 0.3 + 0.6, 1, 0, ease.cubicOut);
          this._domNavItemList[i].style.transform = `translate3d(0,${-v * properties.paddingX}px,0) translate3d(0,${v * -100}%,0)`;
        }
      }
      if (this._domNavLine) {
        this._domNavLine.style.opacity = String(math.fit(st - 0.7, 0, 0.3, 0, 1));
      }
    }

    this._domContainer?.classList.toggle("is-light", this._theme === "light");
  }
}

export const siteHeader = new SiteHeaderController();

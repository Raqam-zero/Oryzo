class BrowserInfo {
  isMobile = false;
  isTablet = false;
  isDesktop = true;
  device: "mobile" | "desktop" = "desktop";
  isAndroid = false;
  isIOS = false;
  isMacOS = false;
  isWindows = false;
  isLinux = false;
  ua = "";
  isEdge = false;
  isIE = false;
  isFirefox = false;
  isChrome = false;
  isOpera = false;
  isSafari = false;
  isSupportMSAA = true;
  isRetina = false;
  devicePixelRatio = 1;
  cpuCoreCount = 1;
  baseUrl = "";
  isIFrame = false;
  isSupportAvif = false;

  init() {
    if (typeof window === "undefined") return;
    const uaRaw = navigator.userAgent || navigator.vendor || "";
    const ua = uaRaw.toLowerCase();
    this.ua = ua;

    const isAndroidDevice = !/like android/i.test(uaRaw) && /android/i.test(uaRaw);
    let iOSDevice = (/iphone|ipod|ipad/i.exec(uaRaw)?.[0] || "").toLowerCase();
    if (
      !iOSDevice &&
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 2
    ) {
      iOSDevice = "ipad";
    }

    const isTablet =
      (/tablet/i.test(uaRaw) && !/tablet pc/i.test(uaRaw)) ||
      iOSDevice === "ipad" ||
      (isAndroidDevice && !/[^-]mobi/i.test(uaRaw)) ||
      (!/nexus\s*[0-6]\s*/i.test(uaRaw) && /nexus\s*[0-9]+/i.test(uaRaw));

    const isMobilePhone =
      !isTablet &&
      (/[^-]mobi/i.test(uaRaw) ||
        iOSDevice === "iphone" ||
        iOSDevice === "ipod" ||
        isAndroidDevice ||
        /nexus\s*[0-6]\s*/i.test(uaRaw));

    this.isTablet = isTablet;
    this.isMobile = isMobilePhone || isTablet;
    this.isDesktop = !this.isMobile;
    this.device = this.isMobile ? "mobile" : "desktop";
    this.isAndroid = isAndroidDevice;
    this.isIOS = !!iOSDevice;
    this.isMacOS = /macintosh/i.test(uaRaw);
    this.isWindows = /windows /i.test(uaRaw);
    this.isLinux = ua.includes("linux");

    this.isEdge = /(edge|edgios|edga|edg)/i.test(uaRaw);
    this.isIE = /msie|trident/i.test(uaRaw);
    this.isFirefox = /firefox|iceweasel|fxios/i.test(uaRaw);
    this.isOpera = /opera|opr\/|opios/i.test(uaRaw);
    this.isChrome = !this.isEdge && !this.isOpera && /chrome|crios|crmo|chromium/i.test(uaRaw);
    this.isSafari = !this.isChrome && !this.isEdge && /safari|applewebkit/i.test(uaRaw);
    this.isSupportMSAA = !ua.includes("version/15.4 ");
    this.devicePixelRatio = window.devicePixelRatio || 1;
    this.isRetina = this.devicePixelRatio >= 1.5;
    this.cpuCoreCount = navigator.hardwareConcurrency || 1;
    this.baseUrl = document.location.origin;
    this.isIFrame = window.self !== window.top;
  }
}

export const browser = new BrowserInfo();

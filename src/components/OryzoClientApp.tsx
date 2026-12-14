"use client";

import { useEffect, useRef } from "react";
import { input } from "@/engine/core/input";
import { properties } from "@/engine/core/properties";
import { scrollManager } from "@/engine/core/scrollManager";
import { settings } from "@/engine/core/settings";
import { Tween } from "@/engine/core/tween";
import { pagesManager } from "@/engine/ui/pageManager";
import { revertAllSplitTexts } from "@/engine/ui/sectionBase";
import { ui } from "@/engine/ui/ui";
import { webglApp } from "@/engine/webgl/webglApp";
import { Preloader } from "./chrome/Preloader";
import { ScrollIndicator } from "./chrome/ScrollIndicator";
import { SiteFooter } from "./chrome/SiteFooter";
import { SiteHeader } from "./chrome/SiteHeader";
import { SvgSymbols } from "./chrome/SvgSymbols";
import { VideoOverlay } from "./chrome/VideoOverlay";
import { AiSection } from "./sections/AiSection";
import { EncryptionSection } from "./sections/EncryptionSection";
import { FeaturesSection } from "./sections/FeaturesSection";
import { FooterSection } from "./sections/FooterSection";
import { GripSection } from "./sections/GripSection";
import { HeroSection } from "./sections/HeroSection";
import { OpenWeightSection } from "./sections/OpenWeightSection";
import { ProductSection } from "./sections/ProductSection";
import { SocialContentSection } from "./sections/SocialContentSection";
import { SustainabilitySection } from "./sections/SustainabilitySection";
import { TestimoniesSection } from "./sections/TestimoniesSection";
import { WearableSection } from "./sections/WearableSection";

export function OryzoClientApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const docEl = document.documentElement;
    docEl.classList.remove("no-js");
    const isMobileUA = /(ipad|iphone|android)/i.test(
      (navigator.userAgent || navigator.vendor || "").toLowerCase()
    );
    docEl.classList.add(isMobileUA ? "is-mobile" : "is-desktop");

    settings.initFromWindow();

    let needsResize = false;
    let rafId = 0;
    let dateTime = performance.now();
    const lazyImgs: HTMLImageElement[] = [];
    let lazyTimer: number | undefined;
    let disposed = false;

    const performResize = () => {
      properties.isResizing = true;
      const vw = (properties.viewportWidth = window.innerWidth);
      const vh = (properties.viewportHeight = window.innerHeight);
      properties.viewportResolution.set(vw, vh);
      docEl.style.setProperty("--vh", `${vh * 0.01}px`);

      const mobile = vw < 768;
      properties.useMobileLayout = mobile;
      properties.sharedUniforms.u_useMobileLayout.value = mobile;

      const heroInner = document.querySelector("#hero .section__inner");
      if (heroInner) {
        const cs = getComputedStyle(heroInner);
        properties.paddingX = parseFloat(cs.getPropertyValue("padding-left")) || 0;
        properties.paddingY = parseFloat(cs.getPropertyValue("padding-top")) || 0;
      }

      const upScale = settings.UP_SCALE;
      let pxW = vw * settings.DPR;
      let pxH = vh * settings.DPR;
      if (settings.USE_PIXEL_LIMIT && pxW * pxH > settings.MAX_PIXEL_COUNT) {
        const ratio = pxW / Math.max(1, pxH);
        pxH = Math.sqrt(settings.MAX_PIXEL_COUNT / ratio);
        pxW = Math.ceil(pxH * ratio);
        pxH = Math.ceil(pxH);
      }

      properties.width = Math.ceil(pxW / upScale);
      properties.height = Math.ceil(pxH / upScale);
      properties.resolution.set(properties.width, properties.height);
      properties.webglDPR = Math.max(properties.width, properties.height) / Math.max(1, vw, vh);

      scrollManager.resize(vw, vh);
      pagesManager.resize(vw, vh);
      ui.resize(vw, vh);
      webglApp.resize(properties.width, properties.height);
      scrollManager.resize(vw, vh);
      properties.isResizing = false;
    };

    const onResize = () => {
      needsResize = true;
    };

    const preventWheel = (e: WheelEvent) => {
      e.preventDefault();
    };

    const preventGesture = (e: Event) => {
      e.preventDefault();
      (document.body.style as unknown as { zoom?: string | number }).zoom = 1;
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("wheel", preventWheel, { passive: false });
    document.addEventListener("gesturestart", preventGesture);
    document.addEventListener("gesturechange", preventGesture);
    document.addEventListener("gestureend", preventGesture);

    const vwInit = (properties.viewportWidth = window.innerWidth);
    const vhInit = (properties.viewportHeight = window.innerHeight);
    properties.width = vwInit;
    properties.height = vhInit;

    webglApp.initEngine(canvas);
    input.preInit();
    scrollManager.init();
    ui.preInit();
    pagesManager.preInit();
    webglApp.preInit();
    performResize();

    const onInit = () => {
      if (disposed) return;
      ui.init();
      pagesManager.init();
      webglApp.init();
      properties.hasInitialized = true;
    };

    const onStart = () => {
      if (disposed) return;
      ui.start();
      pagesManager.start(properties.viewportWidth, properties.viewportHeight);
      properties.hasStarted = true;
      performResize();

      lazyTimer = window.setTimeout(() => {
        document.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
          if (img.loading === "lazy") lazyImgs.push(img);
        });
      }, 1000);

      scrollManager.isActive = true;
      if (settings.JUMP_SECTION !== "") {
        scrollManager.scrollTo(settings.JUMP_SECTION, settings.JUMP_OFFSET, true);
      }
    };

    ui.preload(onInit, onStart);

    const loop = () => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);

      if (lazyImgs.length) {
        const nextImg = lazyImgs.shift();
        if (nextImg) nextImg.loading = "eager";
      }

      const now = performance.now();
      let dt = (now - dateTime) / 1000;
      dateTime = now;
      dt = Math.min(dt, 1 / 20);

      if (needsResize) {
        performResize();
        needsResize = false;
      }

      if (properties.hasStarted) {
        properties.startTime += dt;
      }

      Tween.autoUpdate(dt);
      input.update(dt);
      scrollManager.update(dt);
      pagesManager.update(dt);
      ui.update(dt);
      webglApp.update(dt);
      input.postUpdate();
      properties.tick++;
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (lazyTimer !== undefined) window.clearTimeout(lazyTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", preventWheel);
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
      input.dispose();
      ui.dispose();
      pagesManager.dispose();
      revertAllSplitTexts();
      webglApp.dispose();
      docEl.classList.remove("is-ready");
    };
  }, []);

  return (
    <>
      <SvgSymbols />
      <canvas id="canvas" ref={canvasRef} />
      <div id="ui">
        <div id="site-content">
          <div id="pages-container">
            <div className="page">
              <HeroSection />
              <AiSection />
              <WearableSection />
              <FeaturesSection />
              <EncryptionSection />
              <GripSection />
              <SustainabilitySection />
              <TestimoniesSection />
              <SocialContentSection />
              <ProductSection />
              <OpenWeightSection />
              <FooterSection />
            </div>
          </div>
        </div>
        <Preloader />
        <SiteHeader />
        <SiteFooter />
        <ScrollIndicator />
        <VideoOverlay />
      </div>
    </>
  );
}

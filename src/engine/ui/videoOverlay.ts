import Player from "@vimeo/player";
import { browser } from "../core/browser";
import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { VIDEO_LIST } from "./sectionBase";

class VideoOverlayController {
  domVideoContainer: HTMLElement | null = null;
  domVideoCursor: HTMLElement | null = null;
  domVimeoEntryPoint: HTMLElement | null = null;
  domVideoMuteBtn: HTMLElement | null = null;
  domMobileCloseButton: HTMLElement | null = null;
  domVideoInner: HTMLElement | null = null;
  videoPlayer: Player | null = null;

  isOpened = false;
  openedRatio = 0;
  isVideoMuted = false;
  isControlsHover = false;
  isVideoHover = false;
  isVideoPlaying = false;
  isVideoReady = false;
  videoPercentageWatched = 0;
  videoDuration = 0;
  videoWidth = 1920;
  videoHeight = 1080;
  hasInitialized = false;
  currentVideoId: string | null = null;
  isPrefetching = false;
  isPrefetched = false;
  usesNativePlayer = false;
  playingRatio = 0;

  private _cleanupFns: Array<() => void> = [];

  preInit() {
    if (this.hasInitialized) return;
    this.domVideoContainer = document.querySelector("#video-overlay");
    this.domVideoCursor = document.querySelector("#video-overlay-cursor");
    this.domVimeoEntryPoint = document.querySelector("#video-overlay__vimeo-video");
    this.domVideoMuteBtn = document.querySelector("#video-overlay__mute-btn");
    this.domMobileCloseButton = document.querySelector("#video-overlay__mobile-close-btn");
    this.domVideoInner = document.getElementById("video-overlay__inner");

    if (!this.domVideoContainer || !this.domVimeoEntryPoint || !this.domVideoMuteBtn || !this.domVideoInner) {
      return;
    }

    if (browser.isMobile) {
      this.initMobilePlayer();
    } else {
      this.initDesktopPlayer();
    }

    const onContainerClick = () => this.close();
    const onCloseClick = (e: MouseEvent) => {
      e.stopPropagation();
      this.close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && this.isOpened) {
        this.close();
      }
    };
    this.domVideoContainer.addEventListener("click", onContainerClick);
    this.domMobileCloseButton?.addEventListener("click", onCloseClick);
    window.addEventListener("keydown", onKeyDown);
    this._cleanupFns.push(() => {
      this.domVideoContainer?.removeEventListener("click", onContainerClick);
      this.domMobileCloseButton?.removeEventListener("click", onCloseClick);
      window.removeEventListener("keydown", onKeyDown);
    });

    this.hasInitialized = true;
  }

  dispose() {
    for (const fn of this._cleanupFns) fn();
    this._cleanupFns.length = 0;
    if (this.videoPlayer) {
      try {
        this.videoPlayer.destroy();
      } catch {
        // ignore
      }
      this.videoPlayer = null;
    }
    this.domVimeoEntryPoint?.replaceChildren();
    if (this.domVideoMuteBtn) {
      this.domVideoMuteBtn.onmouseenter = null;
      this.domVideoMuteBtn.onmouseleave = null;
      this.domVideoMuteBtn.onclick = null;
    }
    if (this.domVideoInner) {
      this.domVideoInner.onmouseenter = null;
      this.domVideoInner.onmouseleave = null;
    }
    this.hasInitialized = false;
    this.isOpened = false;
    this.openedRatio = 0;
    this.isVideoPlaying = false;
    this.isVideoReady = false;
    this.isPrefetched = false;
    this.isPrefetching = false;
    this.isControlsHover = false;
    this.isVideoHover = false;
    scrollManager.isModalOpen = false;
  }

  private _createIframeElement(url: string, extraQuery = ""): HTMLIFrameElement {
    const sep = url.includes("?") ? "&" : "?";
    const iframe = document.createElement("iframe");
    iframe.src = `${url}${sep}title=0&byline=0&controls=0&portrait=0&dnt=1&playsinline=1${extraQuery}`;
    iframe.style.cssText = "width:100%;height:100%;border:0;display:block;pointer-events:none;";
    iframe.setAttribute("allow", "autoplay; fullscreen; picture-in-picture; encrypted-media");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.setAttribute("playsinline", "");
    return iframe;
  }

  private _bindPlayerEvents(player: Player) {
    player.on("ended", () => this.close());
    player.on("play", () => {
      if (!this.isOpened) {
        player.pause().catch(() => {});
        return;
      }
      this.isVideoPlaying = true;
    });
    player.on("playing", () => {
      if (this.isOpened) this.isVideoPlaying = true;
    });
    player.on("pause", () => {
      this.isVideoPlaying = false;
    });
  }

  initDesktopPlayer() {
    if (!this.domVideoMuteBtn || !this.domVideoInner || !this.domVimeoEntryPoint) return;
    this.usesNativePlayer = false;
    this.domVideoMuteBtn.onmouseenter = () => {
      this.isControlsHover = true;
    };
    this.domVideoMuteBtn.onmouseleave = () => {
      this.isControlsHover = false;
    };

    this.domVimeoEntryPoint.replaceChildren();
    const iframe = this._createIframeElement(VIDEO_LIST.MAIN_VIDEO_REEL);
    this.domVimeoEntryPoint.appendChild(iframe);

    const player = new Player(iframe);
    this.videoPlayer = player;
    this.currentVideoId = VIDEO_LIST.MAIN_VIDEO_REEL;

    player.ready().then(() => {
      if (this.videoPlayer !== player) return;
      this.isVideoReady = true;
      player.getVideoWidth().then((w) => (this.videoWidth = w)).catch(() => {});
      player.getVideoHeight().then((h) => (this.videoHeight = h)).catch(() => {});
      player.getDuration().then((d) => (this.videoDuration = d)).catch(() => {});
    }).catch(() => {});

    this.domVideoInner.onmouseenter = () => {
      this.isVideoHover = true;
    };
    this.domVideoInner.onmouseleave = () => {
      this.isVideoHover = false;
    };

    const onInnerClick = (e: MouseEvent) => {
      e.stopPropagation();
      this.togglePlayPause();
    };
    this.domVideoInner.addEventListener("click", onInnerClick);
    this._cleanupFns.push(() => this.domVideoInner?.removeEventListener("click", onInnerClick));

    this._bindPlayerEvents(player);

    this.domVideoMuteBtn.onclick = (e: MouseEvent) => {
      e.stopPropagation();
      if (!this.videoPlayer || !this.domVideoMuteBtn) return;
      if (this.isVideoMuted) {
        this.videoPlayer.setVolume(1);
        this.isVideoMuted = false;
        this.domVideoMuteBtn.classList.remove("is-muted");
      } else {
        this.videoPlayer.setVolume(0);
        this.isVideoMuted = true;
        this.domVideoMuteBtn.classList.add("is-muted");
      }
    };
  }

  initMobilePlayer() {
    if (!this.domVideoMuteBtn || !this.domVideoInner) return;
    this.usesNativePlayer = true;
    if (this.domVideoCursor) this.domVideoCursor.style.display = "none";

    const onInnerClick = (e: MouseEvent) => {
      e.stopPropagation();
      if (this.videoPlayer) this.togglePlayPause();
    };
    this.domVideoInner.addEventListener("click", onInnerClick);
    this._cleanupFns.push(() => this.domVideoInner?.removeEventListener("click", onInnerClick));

    this.domVideoMuteBtn.onclick = (e: MouseEvent) => {
      e.stopPropagation();
      if (!this.videoPlayer || !this.domVideoMuteBtn) return;
      if (this.isVideoMuted) {
        this.videoPlayer.setVolume(1);
        this.isVideoMuted = false;
        this.domVideoMuteBtn.classList.remove("is-muted");
      } else {
        this.videoPlayer.setVolume(0);
        this.isVideoMuted = true;
        this.domVideoMuteBtn.classList.add("is-muted");
      }
    };
  }

  createMobileIframe(url = VIDEO_LIST.MAIN_VIDEO_REEL) {
    this.destroyMobileIframe();
    if (!this.domVimeoEntryPoint) return;

    const iframe = this._createIframeElement(url, "&autoplay=1&muted=1");
    this.domVimeoEntryPoint.appendChild(iframe);

    this.videoPlayer = new Player(iframe);
    this._bindPlayerEvents(this.videoPlayer);
    this.isVideoMuted = true;
    this.domVideoMuteBtn?.classList.add("is-muted");
  }

  destroyMobileIframe() {
    if (this.videoPlayer && this.usesNativePlayer) {
      try {
        this.videoPlayer.destroy();
      } catch {
        // ignore
      }
      this.videoPlayer = null;
    }
    this.domVimeoEntryPoint?.querySelector("iframe")?.remove();
    this.isVideoPlaying = false;
  }

  prefetch(url = VIDEO_LIST.MAIN_VIDEO_REEL) {
    if (
      this.usesNativePlayer ||
      this.isPrefetched ||
      this.isPrefetching ||
      this.currentVideoId === url ||
      !this.videoPlayer
    ) {
      return;
    }
    this.isPrefetching = true;
    this.currentVideoId = url;
    (this.videoPlayer as unknown as { loadVideo: (id: string) => Promise<void> })
      .loadVideo(url)
      .then(async () => {
        if (!this.videoPlayer) return;
        this.videoWidth = await this.videoPlayer.getVideoWidth();
        this.videoHeight = await this.videoPlayer.getVideoHeight();
        this.videoDuration = await this.videoPlayer.getDuration();
        this.isVideoReady = true;
        this.isPrefetching = false;
        this.isPrefetched = true;
      })
      .catch(() => {
        this.isPrefetching = false;
      });
  }

  initAndPlayVideo(url = VIDEO_LIST.MAIN_VIDEO_REEL) {
    if (this.usesNativePlayer) {
      this.open(url);
      return;
    }
    if (this.currentVideoId === url) {
      this.isPrefetched = false;
      this.open();
      return;
    }
    if (!this.videoPlayer) return;
    this.isVideoReady = false;
    this.currentVideoId = url;
    (this.videoPlayer as unknown as { loadVideo: (id: string) => Promise<void> })
      .loadVideo(url)
      .then(async () => {
        if (!this.videoPlayer) return;
        this.videoWidth = await this.videoPlayer.getVideoWidth();
        this.videoHeight = await this.videoPlayer.getVideoHeight();
        this.videoDuration = await this.videoPlayer.getDuration();
        this.isVideoReady = true;
        this.open();
      })
      .catch(() => {});
  }

  init() {
    if (this.domVideoContainer) {
      this.domVideoContainer.style.opacity = "0";
      this.domVideoContainer.style.display = "none";
    }
  }

  resize() {}

  update(dt: number) {
    if (!this.hasInitialized || !this.domVideoContainer) return;

    this.openedRatio = math.saturate(this.openedRatio + 2 * (this.isOpened ? dt : -dt));
    const eased = ease.quadInOut(this.openedRatio);
    this.domVideoContainer.style.opacity = String(eased);
    this.domVideoContainer.style.display = this.openedRatio > 0 ? "block" : "none";

    if (!this.isOpened && this.isVideoPlaying && this.videoPlayer) {
      this.videoPlayer.pause().catch(() => {});
    }

    if (this.openedRatio === 0) {
      if (this.usesNativePlayer && this.videoPlayer) {
        this.destroyMobileIframe();
      }
      return;
    }

    if (!properties.useMobileLayout && this.domVideoCursor) {
      const mx = input.mouseXY.x;
      const my = input.mouseXY.y;
      const px = (mx * 0.5 + 0.5) * properties.viewportWidth;
      const py = (0.5 - my * 0.5) * properties.viewportHeight;
      const scale = (this.isControlsHover ? 0.2 : 1) * this.openedRatio;
      let state = "close";
      if (this.isVideoHover) {
        state = this.isVideoPlaying ? "pause" : "play";
      }
      this.domVideoCursor.dataset.state = state;
      this.domVideoCursor.style.display = "flex";
      this.domVideoCursor.style.transform = `translate3d(${px}px, ${py}px, 0) translate3d(-50%, -50%, 0) scale(${scale})`;
    } else if (this.domVideoCursor) {
      this.domVideoCursor.style.display = "none";
    }

    this.playingRatio = math.saturate(this.playingRatio + dt * (this.isVideoPlaying ? 1 : -1));
    const pulse =
      this.playingRatio * (0.5 + 0.25 * (Math.sin(0.25 * properties.time * Math.PI * 2) + 1));
    this.domVideoInner?.style.setProperty("--pulse", String(pulse));
  }

  togglePlayPause() {
    if (!this.videoPlayer) return;
    if (this.isVideoPlaying) {
      this.isVideoPlaying = false;
      this.videoPlayer.pause().catch(() => {});
    } else {
      this.isVideoPlaying = true;
      this.videoPlayer.play().catch(() => {
        this.isVideoPlaying = false;
      });
    }
  }

  open(url?: string) {
    this.isOpened = true;
    scrollManager.isModalOpen = true;
    if (this.domVideoContainer) {
      this.domVideoContainer.style.display = "block";
    }
    if (this.usesNativePlayer) {
      this.createMobileIframe(url);
      return;
    }
    const player = this.videoPlayer;
    if (!player) return;
    this.isVideoMuted = false;
    this.domVideoMuteBtn?.classList.remove("is-muted");
    player.ready().then(() => {
      if (!this.isOpened || this.videoPlayer !== player) return;
      player.setVolume(1).catch(() => {});
      player.setCurrentTime(0).catch(() => {});
      player.play().then(() => {
        if (this.isOpened) this.isVideoPlaying = true;
      }).catch(() => {
        player.setVolume(0).then(() => {
          player.play().then(() => {
            if (this.isOpened) this.isVideoPlaying = true;
          }).catch(() => {});
        }).catch(() => {});
        this.isVideoMuted = true;
        this.domVideoMuteBtn?.classList.add("is-muted");
      });
    }).catch(() => {});
  }

  close() {
    this.isOpened = false;
    this.isVideoPlaying = false;
    scrollManager.isModalOpen = false;
    if (!this.videoPlayer) return;
    if (this.usesNativePlayer) {
      this.videoPlayer.pause().catch(() => {});
      return;
    }
    this.videoPlayer.pause().catch(() => {});
    this.videoPlayer.setCurrentTime(0).catch(() => {});
  }
}

export const videoOverlay = new VideoOverlayController();

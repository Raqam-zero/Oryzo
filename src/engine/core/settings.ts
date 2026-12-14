import type { TextureDataType } from "three";
import { browser } from "./browser";

class Settings {
  MODEL_PATH = "/models/";
  IMAGE_PATH = "/images/";
  TEXTURE_PATH = "/textures/";
  AUDIO_PATH = "/audios/";
  RENDER_TARGET_FLOAT_TYPE: TextureDataType | null = null;
  DATA_FLOAT_TYPE: TextureDataType | null = null;
  USE_FLOAT_PACKING = false;
  USE_WEBGL2 = true;
  DPR_RAW = 1;
  DPR = 1;
  USE_PIXEL_LIMIT = true;
  MAX_PIXEL_COUNT = 2560 * 1440;
  UP_SCALE = 1;
  JUMP_SECTION = "";
  JUMP_OFFSET = 0;
  IS_DEV = false;
  LOG = false;
  SKIP_ANIMATION = false;
  LOOK_DEV_MODE = false;
  HIDE_UI = false;
  SHOW_FPS = false;

  initFromWindow() {
    browser.init();
    this.DPR_RAW = browser.devicePixelRatio;
    this.DPR = Math.min(1.5, browser.devicePixelRatio);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.forEach((value, key) => {
      const self = this as unknown as Record<string, unknown>;
      if (self[key] !== undefined) {
        if (typeof self[key] === "boolean") {
          self[key] = !(value === "0" || value === "false");
        } else if (typeof self[key] === "number") {
          self[key] = parseFloat(value);
        } else if (typeof self[key] === "string") {
          self[key] = value;
        }
      }
    });
  }
}

export const settings = new Settings();

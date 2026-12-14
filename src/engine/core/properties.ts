import { Color, Matrix4, Object3D, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { AssetLoader } from "./loader";
import { MinSignal } from "./signal";
import type { TAAPerspectiveCamera } from "../webgl/taaCamera";

class Properties {
  isSecureConnection = false;
  isResizing = false;
  useMobileLayout = false;
  loader = new AssetLoader();
  percent = 0;
  easedPercent = 0;
  _isSupportedDevice = false;
  _isSupportedBrowser = false;
  _isSupportedWebGL = false;
  _isSupportedMobileOrientation = true;
  _isSupported = false;
  time = 0;
  deltaTime = 0;
  tick = 0;
  hasInitialized = false;
  hasStarted = false;
  startTime = 0;
  viewportWidth = 0;
  viewportHeight = 0;
  width = 0;
  height = 0;
  webglDPR = 1;
  renderer: WebGLRenderer | null = null;
  scene: Scene | null = null;
  camera: TAAPerspectiveCamera | null = null;
  cameraDirection = new Vector3(0, 0, -1);
  resolution = new Vector2(1, 1);
  viewportResolution = new Vector2(1, 1);
  bgColor = new Color("#100904");
  debugAlpha = false;
  skipProfileUpdate = false;
  canvas: HTMLCanvasElement | null = null;
  gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  webglOpts: WebGLContextAttributes = {
    antialias: false,
    alpha: false,
    xrCompatible: true,
  };
  sharedUniforms = {
    u_useMobileLayout: { value: false },
    u_brdfLut: { value: null as unknown },
    u_cameraMVP: { value: null as Matrix4 | null },
    u_cameraDirection: { value: this.cameraDirection },
    u_time: { value: 0 },
    u_deltaTime: { value: 1 },
    u_resolution: { value: this.resolution },
    u_viewportResolution: { value: this.viewportResolution },
    u_bgColor: { value: this.bgColor },
  };
  glDPR = 1;
  compileList: Object3D[] = [];
  paddingX = 0;
  paddingY = 0;
  cameraLookX = 0;
  cameraLookY = 0;
  cameraDistance = 0.01;
  cameraLookStrength = 0.05;
  cameraLookEaseFactor = 5;
  cameraShakePositionStrength = 0.5;
  cameraShakePositionSpeed = 0.15;
  cameraShakeRotationStrength = 0.003;
  cameraShakeRotationSpeed = 0.3;
  bgColorHex = "#100904";
  opacity = 1;
  exporterSignal = new MinSignal();
  onFirstClicked = new MinSignal();
  drawBuffersExt: { disableiOES?: (cap: number, buf: number) => void } | null = null;

  getMobileUrl(url: string): string {
    return url.replace(/\.([^.]+)$/, "_MOBILE.$1");
  }
}

export const properties = new Properties();

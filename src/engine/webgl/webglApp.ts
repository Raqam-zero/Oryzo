import {
  FloatType,
  HalfFloatType,
  LinearSRGBColorSpace,
  Matrix4,
  Object3D,
  Scene,
  Texture,
  UnsignedByteType,
  WebGLRenderer,
} from "three";
import { browser } from "../core/browser";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { footerScene } from "./footerScene";
import { gobo } from "./gobo";
import { handScene } from "./handScene";
import { heroScene } from "./heroScene";
import { registerWebGLLoaders } from "./loaders";
import { glPositionOffset, postprocessing } from "./postprocessing";
import { screenPaint } from "./screenPaint";
import { registerBaseShaderChunks } from "./shaderChunks";
import { sketches } from "./sketches";
import { stackScene } from "./stackScene";
import { sustainabilityScene } from "./sustainabilityScene";
import { PostProfile, TAAPerspectiveCamera } from "./taaCamera";
import { tableScene } from "./tableScene";
import { textureHelper } from "./textureHelper";
import { wearableScene } from "./wearableScene";

const DEFAULT_POST_PROFILE = new PostProfile();

class VisualsOrchestrator {
  container = new Object3D();

  preInit() {
    this.container.clear();
    bg.container.clear();
    heroScene.container.clear();
    handScene.container.clear();
    wearableScene.container.clear();
    tableScene.container.clear();
    sustainabilityScene.container.clear();
    stackScene.container.clear();
    footerScene.container.clear();
    coaster.container.clear();
    sketches.container.clear();

    gobo.preInit();
    bg.preInit();
    this.container.add(bg.container);

    heroScene.bindCoaster(coaster.sharedUniforms.u_position, (envUniform, lightPos) => {
      coaster.envTexture1Uniform = envUniform;
      coaster.envBlendRatio = 0;
      coaster.lightPosition.copy(lightPos);
    });
    heroScene.preInit();
    this.container.add(heroScene.container);

    handScene.preInit();
    this.container.add(handScene.container);

    wearableScene.preInit();
    this.container.add(wearableScene.container);

    tableScene.preInit();
    this.container.add(tableScene.container);

    sustainabilityScene.preInit();
    this.container.add(sustainabilityScene.container);

    stackScene.preInit();
    this.container.add(stackScene.container);

    footerScene.preInit();
    this.container.add(footerScene.container);

    coaster.preInit();
    this.container.add(coaster.container);

    sketches.preInit();
    this.container.add(sketches.container);
  }

  init() {
    gobo.init();
    bg.init();
    heroScene.init();
    handScene.init();
    wearableScene.init();
    tableScene.init();
    sustainabilityScene.init();
    stackScene.init();
    footerScene.init();
    coaster.init();
    sketches.init();
  }

  resize(width: number, height: number) {
    gobo.resize();
    bg.resize();
    heroScene.resize(width, height);
    handScene.resize();
    wearableScene.resize();
    tableScene.resize(width, height);
  }

  preUpdate(dt: number) {
    postprocessing.blendProfile(DEFAULT_POST_PROFILE, 1);
    gobo.reset();
    coaster.resetTransform();

    bg.preUpdate();
    heroScene.preUpdate();
    handScene.preUpdate();
    wearableScene.preUpdate();
    tableScene.preUpdate();
    sustainabilityScene.preUpdate(dt);
    stackScene.preUpdate(dt);
    footerScene.preUpdate();

    postprocessing.syncProfile();
  }

  update(dt: number) {
    gobo.update(dt);
    bg.update();
    heroScene.update(dt);
    handScene.update(dt);
    wearableScene.update(dt);
    tableScene.update(dt);
    sustainabilityScene.update();
    stackScene.update();
    footerScene.update(dt);
    coaster.update();
    sketches.update();

    tableScene.postUpdate();
    footerScene.postUpdate();
  }
}

export const visuals = new VisualsOrchestrator();

function initWebGLContext(canvas: HTMLCanvasElement): boolean {
  if (settings.USE_WEBGL2 && typeof window.WebGL2RenderingContext !== "undefined") {
    try {
      const gl2 = canvas.getContext("webgl2", properties.webglOpts);
      if (gl2) {
        properties.gl = gl2;
        settings.RENDER_TARGET_FLOAT_TYPE = HalfFloatType;
        settings.DATA_FLOAT_TYPE = FloatType;
        return true;
      }
    } catch {
      // fall through to WebGL1
    }
  }

  settings.USE_WEBGL2 = false;
  if (typeof window.WebGLRenderingContext !== "undefined") {
    try {
      const gl1 =
        (canvas.getContext("webgl", properties.webglOpts) as WebGLRenderingContext | null) ||
        (canvas.getContext("experimental-webgl", properties.webglOpts) as WebGLRenderingContext | null);
      if (!gl1) return false;
      properties.gl = gl1;
      if (
        (gl1.getExtension("OES_texture_float") || gl1.getExtension("OES_texture_half_float")) &&
        gl1.getParameter(gl1.MAX_VERTEX_TEXTURE_IMAGE_UNITS)
      ) {
        settings.RENDER_TARGET_FLOAT_TYPE =
          browser.isIOS || gl1.getExtension("OES_texture_half_float") ? HalfFloatType : FloatType;
        settings.DATA_FLOAT_TYPE = FloatType;
        return true;
      }
      settings.USE_FLOAT_PACKING = true;
      settings.RENDER_TARGET_FLOAT_TYPE = UnsignedByteType;
      settings.DATA_FLOAT_TYPE = UnsignedByteType;
      return false;
    } catch {
      return false;
    }
  }
  return false;
}

class WebGLApp {
  initEngine(canvas: HTMLCanvasElement): boolean {
    const reuseExisting =
      properties.canvas === canvas &&
      properties.renderer &&
      properties.gl &&
      !properties.gl.isContextLost();

    properties.canvas = canvas;
    if (!reuseExisting) {
      const supported = initWebGLContext(canvas);
      properties._isSupportedWebGL = supported;
      properties._isSupported = supported;
      if (!supported || !properties.gl) return false;

      properties.drawBuffersExt = properties.gl.getExtension("OES_draw_buffers_indexed");
      properties.renderer = new WebGLRenderer({
        canvas,
        context: properties.gl,
      });
    } else if (properties.renderer) {
      properties.renderer.setRenderTarget(null);
      properties.renderer.state.reset();
    }

    registerWebGLLoaders();
    properties.scene = new Scene();
    const camera = new TAAPerspectiveCamera(20, 1, 0.2, 3);
    const mvp = new Matrix4();
    camera.mvp = mvp;
    properties.sharedUniforms.u_cameraMVP.value = mvp;
    properties.camera = camera;
    properties.scene.add(camera);

    if (!properties.renderer) return false;
    registerBaseShaderChunks();
    fboHelper.init(properties.renderer, settings.RENDER_TARGET_FLOAT_TYPE);
    textureHelper.init();
    postprocessing.init(properties.scene, camera);
    blueNoise.preInit();
    glPositionOffset.init();
    screenPaint.init();
    postprocessing.addQueue();
    return true;
  }

  preInit() {
    cameraControls.preInit();
    properties.sharedUniforms.u_brdfLut.value = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}brdf.png`,
      { type: "texture" }
    ).content;
    visuals.preInit();
  }

  init() {
    postprocessing.updateSmaaTextures();
    cameraControls.init();
    visuals.init();
    if (properties.scene) {
      properties.scene.add(visuals.container);
    }
  }

  resize(width: number, height: number) {
    if (!properties.renderer || !properties.canvas || !properties.camera) return;
    properties.renderer.setSize(width, height);
    properties.canvas.style.width = `${properties.viewportWidth}px`;
    properties.canvas.style.height = `${properties.viewportHeight}px`;
    properties.camera.aspect = width / Math.max(1, height);
    properties.camera.updateProjectionMatrix();

    postprocessing.setSize(width, height);
    screenPaint.resize(width, height);
    cameraControls.resize();
    visuals.resize(width, height);
  }

  update(dt: number) {
    properties.time = properties.sharedUniforms.u_time.value += dt;
    properties.deltaTime = properties.sharedUniforms.u_deltaTime.value = dt;
    properties.bgColor.setStyle(properties.bgColorHex, LinearSRGBColorSpace);

    blueNoise.update();
    cameraControls.preUpdate(dt);
    visuals.preUpdate(dt);
    screenPaint.update(dt);
    cameraControls.update(dt);
    visuals.update(dt);

    if (properties.scene && properties.camera) {
      postprocessing.render(properties.scene, properties.camera, true);
    }
  }

  getBgClearColorFactor(t: number) {
    return math.saturate(t);
  }

  dispose() {
    postprocessing.dispose();
    visuals.container.clear();
    properties.compileList.length = 0;
    properties.loader.reset();
    properties.hasInitialized = false;
    properties.hasStarted = false;
    properties.startTime = 0;
    properties.time = 0;
    properties.deltaTime = 0;
    properties.tick = 0;
    properties.scene = null;
    properties.camera = null;
  }
}

export const webglApp = new WebGLApp();

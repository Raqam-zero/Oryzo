import {
  BufferGeometry,
  Camera,
  Color,
  Material,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  RawShaderMaterial,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  WebGLRenderTarget,
} from "three";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { fboHelper } from "./fboHelper";

function createHalton(index: number, base: number) {
  let f = 1;
  let r = 0;
  let i = index;
  do {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  } while (i > 0);
  return r;
}

const HALTON_SEQUENCE = Array.from({ length: 8 }, (_, idx) => ({
  x: createHalton(idx + 1, 2),
  y: createHalton(idx + 1, 3),
}));

export interface PostContext {
  width: number;
  height: number;
  texelSize: Vector2;
  fromTexture: Texture;
  toRenderTarget: WebGLRenderTarget;
  sceneRenderTarget: WebGLRenderTarget & { _velocityTexture?: Texture };
  useFloatTexture: boolean;
  camera: Camera;
  sharedUniforms: {
    u_texelSize: { value: Vector2 };
    u_aspect: { value: Vector2 };
    u_resolution: { value: Vector2 };
    u_cameraFovRad: { value: number };
    u_sceneDepthTexture: { value: Texture | null };
    u_cameraNear: { value: number };
    u_cameraFar: { value: number };
  };
  swap(): void;
}

export class PostEffect {
  sharedUniforms: Record<string, { value: unknown }> = {};
  enabled = true;
  material: RawShaderMaterial | null = null;
  renderOrder = 0;

  init(opts?: Record<string, unknown>) {
    if (opts) Object.assign(this, opts);
  }

  needsRender(): boolean {
    return true;
  }

  render(ctx: PostContext, renderToScreen = false) {
    if (this.material?.uniforms.u_texture) {
      this.material.uniforms.u_texture.value = ctx.fromTexture;
    }
    if (this.material) {
      fboHelper.render(this.material, renderToScreen ? null : ctx.toRenderTarget);
    }
    ctx.swap();
  }
}

export class PostLayer extends PostEffect {
  scene!: Scene;
  camera: Camera | null = null;

  constructor() {
    super();
    this.enabled = false;
  }

  override init() {
    this.scene = new Scene();
  }

  override render(ctx: PostContext) {
    const cam = this.camera || ctx.camera;
    const state = fboHelper.getColorState();
    const renderer = properties.renderer;
    if (renderer) {
      renderer.setRenderTarget(
        (ctx as unknown as { fromRenderTarget: WebGLRenderTarget }).fromRenderTarget
      );
      renderer.render(this.scene, cam);
      renderer.setRenderTarget(null);
    }
    fboHelper.setColorState(state);
  }
}

const _c0 = new Color();
const _c1 = new Color();

export class PostProfile {
  bloomAmount = 0;
  bloomRadius = 0.25;
  bloomThreshold = 0.3;
  bloomSmoothWidth = 0.75;
  bloomLumaStrength = 0;
  bloomSelectiveStrength = 0;
  bloomSaturation = 1;
  haloWidth = 0.75;
  haloRGBShift = 0.03;
  haloLeftColorHex = "#ff0000";
  haloMidColorHex = "#00ff00";
  haloRightColorHex = "#0000ff";
  haloStrength = 0;
  haloMaskInner = 0.3;
  haloMaskOuter = 0.5;
  vignetteFrom = 2;
  vignetteTo = 3;
  vignetteColorHex = "#000000";
  saturation = 1;
  contrast = 0;
  brightness = 1;
  tintColorHex = "#0044ef";
  tintOpacity = 0;
  screenPaintDistortionAmount = 0;
  screenPaintDistortionRGBShift = 0.5;
  screenPaintDistortionColorMultiplier = 20;
  screenPaintDistortionMultiplier = 5;
  cameraMotionBlurAmount = 0;
  bokehAmount = 0;
  bokehFNumber = 0.181;
  bokehFocusDistance = 4.5;
  bokehFocalLength = 0.344;
  bokehKFilmHeight = 19.26;
  smaaThreshold = 0.05;
  upscalerSharpness = 1;

  constructor(overrides: Partial<PostProfile> = {}) {
    Object.assign(this, overrides);
  }

  blend(target: Partial<PostProfile>, t = 0) {
    t = math.saturate(t);
    const self = this as unknown as Record<string, string | number>;
    const src = target as unknown as Record<string, string | number>;
    for (const key in target) {
      if (Object.prototype.hasOwnProperty.call(this, key)) {
        const val = src[key];
        if (val !== self[key]) {
          if (typeof self[key] === "string" && typeof val === "string") {
            self[key] = "#" + _c0.setStyle(self[key]).lerp(_c1.setStyle(val), t).getHexString();
          } else if (typeof self[key] === "number" && typeof val === "number") {
            self[key] = math.mix(self[key], val, t);
          }
        }
      }
    }
  }
}

export class TAAPerspectiveCamera extends PerspectiveCamera {
  currentJitterIndex = 0;
  jitterOffset = new Vector2();
  previousJitterOffset = new Vector2();
  projectionMatrixJittered = new Matrix4();
  mvp = new Matrix4();

  constructor(fov = 20, aspect = 1, near = 0.2, far = 3) {
    super(fov, aspect, near, far);
  }

  applyJitter(res: Vector2, useMSAA = false) {
    if (useMSAA || res.x === 0 || res.y === 0) return;
    this.previousJitterOffset.copy(this.jitterOffset);
    this.projectionMatrixJittered.copy(this.projectionMatrix);
    this.currentJitterIndex = (this.currentJitterIndex + 1) % HALTON_SEQUENCE.length;
    const h = HALTON_SEQUENCE[this.currentJitterIndex];
    this.jitterOffset.x = ((h.x - 0.5) / res.x) * 2;
    this.jitterOffset.y = ((h.y - 0.5) / res.y) * 2;
    const { x: jx, y: jy } = this.jitterOffset;
    const e = this.projectionMatrixJittered.elements;
    e[0] += jx * e[3];
    e[4] += jx * e[7];
    e[8] += jx * e[11];
    e[12] += jx * e[15];
    e[1] += jy * e[3];
    e[5] += jy * e[7];
    e[9] += jy * e[11];
    e[13] += jy * e[15];
  }

  resetJitter() {
    this.currentJitterIndex = 0;
    this.jitterOffset.set(0, 0);
    this.previousJitterOffset.set(0, 0);
    this.projectionMatrixJittered.copy(this.projectionMatrix);
  }
}

export interface TAACallbacks {
  onTAABeforeRender?: (
    mesh: TAAMesh,
    camera: TAAPerspectiveCamera,
    gl: WebGL2RenderingContext
  ) => void;
  onTAAAfterRender?: (gl: WebGL2RenderingContext) => void;
}

const taaCallbacks: TAACallbacks = {};
export function setTAACallbacks(cbs: TAACallbacks) {
  Object.assign(taaCallbacks, cbs);
}

export class TAAMesh<
  TGeometry extends BufferGeometry = BufferGeometry,
  TMaterial extends Material | Material[] = Material,
> extends Mesh<TGeometry, TMaterial> {
  tick = -1;
  isTAAMesh = true;
  needsClipping = false;
  onBeforeRenderCustom: Mesh["onBeforeRender"] | null = null;
  onAfterRenderCustom: Mesh["onAfterRender"] | null = null;

  constructor(geometry: TGeometry, material: TMaterial, useMSAA = false) {
    const mats = (Array.isArray(material) ? material : [material]) as ShaderMaterial[];
    mats.forEach((m) => {
      m.uniforms = Object.assign(m.uniforms || {}, {
        viewProjectionMatrixJittered: { value: new Matrix4() },
        viewProjectionMatrix: { value: new Matrix4() },
        prevViewProjectionMatrix: { value: new Matrix4() },
        prevModelMatrix: { value: new Matrix4() },
      });
      if (!useMSAA) {
        m.defines = m.defines || {};
        m.defines.USE_TAA = 1;
      }
      m.needsUpdate = true;
    });

    super(geometry, (Array.isArray(material) ? material[0] : material) as TMaterial);

    if (!useMSAA) {
      this.onBeforeRender = (renderer, scene, camera, g, mat, grp) => {
        const taaCam = camera as TAAPerspectiveCamera;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        taaCallbacks.onTAABeforeRender?.(this as unknown as TAAMesh, taaCam, gl);
        this.updatesTAAMatricesOnBeforeRender(taaCam);
        this.onBeforeRenderCustom?.(renderer, scene, camera, g, mat, grp);
        if (properties.drawBuffersExt?.disableiOES) {
          properties.drawBuffersExt.disableiOES(gl.BLEND, 1);
        }
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      };

      this.onAfterRender = (renderer, scene, camera, g, mat, grp) => {
        this.updatesTAAMatricesOnAfterRender();
        this.onAfterRenderCustom?.(renderer, scene, camera, g, mat, grp);
        const gl = renderer.getContext() as WebGL2RenderingContext;
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
        taaCallbacks.onTAAAfterRender?.(gl);
      };
    }
  }

  updatesTAAMatricesOnBeforeRender(camera: TAAPerspectiveCamera) {
    const sm = this.material as unknown as ShaderMaterial;
    if (!sm.uniforms?.viewProjectionMatrix) return;
    sm.uniforms.viewProjectionMatrix.value.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    sm.uniforms.viewProjectionMatrixJittered.value.multiplyMatrices(
      camera.projectionMatrixJittered,
      camera.matrixWorldInverse
    );
    if (this.tick + 1 !== properties.tick) {
      this.updatesTAAMatricesOnAfterRender();
    }
  }

  updatesTAAMatricesOnAfterRender() {
    const sm = this.material as unknown as ShaderMaterial;
    if (!sm.uniforms?.prevViewProjectionMatrix) return;
    sm.uniforms.prevViewProjectionMatrix.value.copy(sm.uniforms.viewProjectionMatrix.value);
    sm.uniforms.prevModelMatrix.value.copy(this.matrixWorld);
    this.tick = properties.tick;
  }
}

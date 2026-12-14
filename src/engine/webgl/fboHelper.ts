import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  FloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  PlaneGeometry,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  Texture,
  TextureDataType,
  UnsignedByteType,
  UVMapping,
  Vector2,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { browser } from "../core/browser";

export const blitVert = `
attribute vec2 position;
varying vec2 v_uv;
void main(){
  v_uv=position*.5+.5;
  gl_Position=vec4(position,0.,1.);
}`;

export const blitFrag = `
uniform sampler2D u_texture;
varying vec2 v_uv;
void main(){
  gl_FragColor=texture2D(u_texture,v_uv);
}`;

export const uvBlitVert = `
attribute vec2 position;
attribute vec2 uv;
varying vec2 v_uv;
void main(){
  v_uv=uv;
  gl_Position=vec4(position,0.0,1.0);
}`;

export const clearFrag = `
uniform vec4 u_color;
varying vec2 v_uv;
void main(){
  gl_FragColor=u_color;
}`;

export const debugVert = `
attribute vec3 position;
attribute vec2 uv;
uniform vec4 u_transform;
varying vec2 v_uv;
void main(){
  v_uv=uv;
  gl_Position=vec4(position.xy*u_transform.zw+u_transform.xy,0.0,1.0);
}`;

export interface RawShaderOpts {
  uniforms?: Record<string, { value: unknown } | null>;
  vertexShader?: string;
  fragmentShader?: string;
  vertexShaderPrefix?: string;
  fragmentShaderPrefix?: string;
  derivatives?: boolean;
  depthTest?: boolean;
  depthWrite?: boolean;
  blending?: number;
  blendEquation?: number;
  blendSrc?: number;
  blendDst?: number;
  blendEquationAlpha?: number;
  blendDstAlpha?: number;
  blendSrcAlpha?: number;
  transparent?: boolean;
  defines?: Record<string, string | number | boolean>;
  glslVersion?: typeof import("three").GLSL3;
}

class FboHelper {
  isWebGL2 = false;
  MAX_VARYING_VECTORS = 8;
  renderer!: WebGLRenderer;
  quadGeom!: BufferGeometry;
  triGeom!: BufferGeometry;
  floatType: TextureDataType = UnsignedByteType;
  precisionPrefix = "";
  precisionPrefix2 = "";
  vertexPrefix = "";
  fragmentPrefix = "";
  vertexShader = "";

  private _scene!: Scene;
  private _camera!: Camera;
  private _tri!: Mesh;
  copyMaterial!: RawShaderMaterial;
  uvCopyMaterial!: RawShaderMaterial;
  clearMaterial!: RawShaderMaterial;
  private _debugScene!: Scene;
  private _debugMesh!: Mesh;
  private _debugMaterial!: RawShaderMaterial;

  init(renderer: WebGLRenderer, floatType: TextureDataType | null) {
    this.renderer = renderer;
    this.floatType = floatType || UnsignedByteType;
    this.isWebGL2 = renderer.capabilities.isWebGL2;
    const gl = renderer.getContext();
    this.MAX_VARYING_VECTORS = gl.getParameter(gl.MAX_VARYING_VECTORS) || 8;

    this._scene = new Scene();
    this._camera = new Camera();
    this._camera.position.z = 1;

    this.triGeom = new BufferGeometry();
    this.triGeom.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 4, -1, 0, -1, 4, 0]), 3)
    );
    this.quadGeom = new PlaneGeometry(2, 2);
    this._tri = new Mesh(this.triGeom);
    this._tri.frustumCulled = false;
    this._scene.add(this._tri);

    const prec = renderer.capabilities.precision;
    this.precisionPrefix = `precision ${prec} float;\n`;
    this.precisionPrefix2 = `
precision ${prec} float;
precision ${prec} int;
#define IS_WEBGL2 true
`;

    if (this.isWebGL2) {
      this.vertexPrefix = `${this.precisionPrefix2}
precision mediump sampler2DArray;
#define attribute in
#define varying out
#define texture2D texture
`;
      this.fragmentPrefix = `${this.precisionPrefix2}
#define varying in
layout(location = 0) out vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define gl_FragDepthEXT gl_FragDepth
#define texture2D texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLodEXT textureLod
#define texture2DProjLodEXT textureProjLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
#define texture2DProjGradEXT textureProjGrad
#define textureCubeGradEXT textureGrad
`;
    } else {
      this.vertexPrefix = this.precisionPrefix;
      this.fragmentPrefix = this.precisionPrefix;
      gl.getExtension("OES_standard_derivatives");
    }

    this.vertexShader = this.precisionPrefix + blitVert;
    this.copyMaterial = new RawShaderMaterial({
      uniforms: { u_texture: { value: null } },
      vertexShader: this.vertexShader,
      fragmentShader: this.precisionPrefix + blitFrag,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.uvCopyMaterial = new RawShaderMaterial({
      uniforms: { u_texture: { value: null } },
      vertexShader: this.precisionPrefix + uvBlitVert,
      fragmentShader: this.precisionPrefix + blitFrag,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.clearMaterial = new RawShaderMaterial({
      uniforms: { u_color: { value: new Vector4(1, 1, 1, 1) } },
      vertexShader: this.vertexShader,
      fragmentShader: this.precisionPrefix + clearFrag,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });

    const dbgGeom = new PlaneGeometry(1, 1);
    dbgGeom.translate(0.5, -0.5, 0);
    this._debugMaterial = new RawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_transform: { value: new Vector4(0, 0, 1, 1) },
      },
      vertexShader: this.precisionPrefix + debugVert,
      fragmentShader: this.precisionPrefix + blitFrag,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this._debugMesh = new Mesh(dbgGeom, this._debugMaterial);
    this._debugScene = new Scene();
    this._debugScene.frustumCulled = false;
    this._debugScene.add(this._debugMesh);
  }

  copy(texture: Texture | null, target: WebGLRenderTarget | null) {
    this.copyMaterial.uniforms.u_texture.value = texture;
    this.render(this.copyMaterial, target);
  }

  uvCopy(texture: Texture | null, target: WebGLRenderTarget | null) {
    this.uvCopyMaterial.uniforms.u_texture.value = texture;
    this.render(this.uvCopyMaterial, target);
  }

  render(material: RawShaderMaterial, target: WebGLRenderTarget | null = null) {
    if (!this._tri || !this.renderer || !this._scene || !this._camera) return;
    this._tri.material = material;
    if (target) this.renderer.setRenderTarget(target);
    this.renderer.render(this._scene, this._camera);
    if (target) this.renderer.setRenderTarget(null);
  }

  renderGeometry(
    geometry: BufferGeometry,
    material: RawShaderMaterial,
    target: WebGLRenderTarget | null = null
  ) {
    if (!this._tri || !this.triGeom) return;
    this._tri.geometry = geometry;
    this.render(material, target);
    this._tri.geometry = this.triGeom;
  }

  renderMesh(
    object: Scene | Mesh | import("three").Object3D,
    target: WebGLRenderTarget | null = null,
    camera: Camera = this._camera
  ) {
    if (!this._tri || !this.renderer || !this._scene || !camera) return;
    this._tri.visible = false;
    this._scene.add(object);
    this.renderer.setRenderTarget(target);
    this.renderer.render(this._scene, camera);
    this.renderer.setRenderTarget(null);
    this._scene.remove(object);
    this._tri.visible = true;
  }

  clearColor(
    r: number,
    g: number,
    b: number,
    a: number,
    target: WebGLRenderTarget | null = null
  ) {
    this.clearMaterial.uniforms.u_color.value.set(r, g, b, a);
    this.render(this.clearMaterial, target);
  }

  getColorState() {
    if (!this.renderer) {
      return {
        autoClear: true,
        autoClearColor: true,
        autoClearStencil: true,
        autoClearDepth: true,
        clearColor: 0,
        clearAlpha: 1,
      };
    }
    const c = new Color();
    this.renderer.getClearColor(c);
    return {
      autoClear: this.renderer.autoClear,
      autoClearColor: this.renderer.autoClearColor,
      autoClearStencil: this.renderer.autoClearStencil,
      autoClearDepth: this.renderer.autoClearDepth,
      clearColor: c.getHex(),
      clearAlpha: this.renderer.getClearAlpha(),
    };
  }

  setColorState(state: {
    autoClear: boolean;
    autoClearColor: boolean;
    autoClearStencil: boolean;
    autoClearDepth: boolean;
    clearColor: number;
    clearAlpha: number;
  }) {
    if (!this.renderer) return;
    this.renderer.setClearColor(state.clearColor, state.clearAlpha);
    this.renderer.autoClear = state.autoClear;
    this.renderer.autoClearColor = state.autoClearColor;
    this.renderer.autoClearStencil = state.autoClearStencil;
    this.renderer.autoClearDepth = state.autoClearDepth;
  }

  createRawShaderMaterial(opts: RawShaderOpts): RawShaderMaterial {
    const o = {
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      vertexShader: blitVert,
      fragmentShader: blitFrag,
      derivatives: false,
      ...opts,
    };
    const isGlsl3 = !!o.glslVersion;
    const vPrefix =
      o.vertexShaderPrefix ?? (isGlsl3 || o.derivatives ? this.vertexPrefix : this.precisionPrefix);
    const fPrefix =
      o.fragmentShaderPrefix ??
      (isGlsl3 || o.derivatives ? this.fragmentPrefix : this.precisionPrefix);
    const rest = { ...o } as Record<string, unknown>;
    delete rest.vertexShaderPrefix;
    delete rest.fragmentShaderPrefix;
    delete rest.derivatives;
    return new RawShaderMaterial({
      ...rest,
      vertexShader: vPrefix + o.vertexShader,
      fragmentShader: fPrefix + o.fragmentShader,
    } as ConstructorParameters<typeof RawShaderMaterial>[0]);
  }

  createDataTexture(
    data: ArrayBufferView | ImageBitmap | null,
    width: number,
    height: number,
    isFloat = false,
    isNearest = true
  ): DataTexture {
    const tex = new DataTexture(
      data as never,
      width,
      height,
      RGBAFormat,
      isFloat ? FloatType : UnsignedByteType,
      UVMapping,
      ClampToEdgeWrapping,
      ClampToEdgeWrapping,
      isNearest ? NearestFilter : LinearFilter,
      isNearest ? NearestFilter : LinearFilter,
      0
    );
    tex.needsUpdate = true;
    return tex;
  }

  createRenderTarget(
    width: number,
    height: number,
    isNearest = false,
    type: boolean | TextureDataType = false,
    samples = 0,
    count = 1
  ): WebGLRenderTarget {
    return new WebGLRenderTarget(width, height, {
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      magFilter: isNearest ? NearestFilter : LinearFilter,
      minFilter: isNearest ? NearestFilter : LinearFilter,
      type: type === true ? this.floatType : type || UnsignedByteType,
      anisotropy: 0,
      depthBuffer: false,
      stencilBuffer: false,
      samples: browser.isSupportMSAA ? samples : 0,
      count,
    });
  }

  createMultisampleRenderTarget(
    width: number,
    height: number,
    isNearest = false,
    type: boolean | TextureDataType = false,
    samples = 8,
    count = 1
  ): WebGLRenderTarget {
    if (!this.renderer || !this.isWebGL2 || !browser.isSupportMSAA) {
      return this.createRenderTarget(width, height, isNearest, type, samples, count);
    }
    return new WebGLRenderTarget(width, height, {
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      magFilter: isNearest ? NearestFilter : LinearFilter,
      minFilter: isNearest ? NearestFilter : LinearFilter,
      type: type === true ? this.floatType : type || UnsignedByteType,
      anisotropy: 0,
      depthBuffer: false,
      stencilBuffer: false,
      samples,
      count,
    });
  }

  clearMultisampleRenderTargetState(target?: WebGLRenderTarget | null) {
    const rt = target || this.renderer?.getRenderTarget();
    if (!rt || !rt.samples) return;
    const props = this.renderer.properties.get(rt) as {
      __webglMultisampledFramebuffer?: WebGLFramebuffer;
      __webglFramebuffer?: WebGLFramebuffer;
    };
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, props.__webglMultisampledFramebuffer || null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, props.__webglFramebuffer || null);
    let mask = gl.COLOR_BUFFER_BIT;
    if (rt.depthBuffer) mask |= gl.DEPTH_BUFFER_BIT;
    if (rt.stencilBuffer) mask |= gl.STENCIL_BUFFER_BIT;
    gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, mask, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, props.__webglMultisampledFramebuffer || null);
  }

  debugTo(texture: Texture | null, width = 500, height = 500, x = 0, y = 0) {
    if (!this.renderer || !this._debugMaterial || !texture) return;
    const size = this.renderer.getSize(new Vector2());
    const nx = (x / size.width) * 2 - 1;
    const ny = 1 - (y / size.height) * 2;
    const nw = (width / size.width) * 2;
    const nh = (height / size.height) * 2;
    this._debugMaterial.uniforms.u_texture.value = texture;
    this._debugMaterial.uniforms.u_transform.value.set(nx, ny, nw, nh);
    const state = this.getColorState();
    this.renderer.autoClearColor = false;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this._debugScene, this._camera);
    this.setColorState(state);
  }
}

export const fboHelper = new FboHelper();

import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  OrthographicCamera,
  ShaderMaterial,
  Sphere,
  Texture,
  Vector2,
  Vector3,
} from "three";
import { properties } from "../core/properties";
import { fboHelper } from "./fboHelper";

interface BMFontChar {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  xoffset: number;
  yoffset: number;
  xadvance: number;
  page?: number;
}

interface BMFontData {
  common: {
    lineHeight: number;
    base: number;
    scaleW: number;
    scaleH: number;
  };
  chars: BMFontChar[];
  kernings?: Array<{ first: number; second: number; amount: number }>;
}

interface GlyphItem {
  position: [number, number];
  data: BMFontChar;
}

function getKerning(font: BMFontData, first: number, second: number): number {
  if (!font.kernings) return 0;
  for (let i = 0; i < font.kernings.length; i++) {
    const k = font.kernings[i];
    if (k.first === first && k.second === second) return k.amount;
  }
  return 0;
}

export class MSDFTextGeometry extends BufferGeometry {
  private _options: { font: BMFontData; text?: string; letterSpacing?: number };

  constructor(opts: { font: BMFontData; text?: string; letterSpacing?: number }) {
    super();
    this._options = { ...opts };
    this.update(this._options);
  }

  update(opts: Partial<{ font: BMFontData; text: string; letterSpacing: number }>) {
    this._options = { ...this._options, ...opts };
    const font = this._options.font;
    if (!font) return;
    const text = this._options.text || "";
    const letterSpacing = this._options.letterSpacing ?? 0;

    const charMap = new Map<number, BMFontChar>();
    for (const c of font.chars) charMap.set(c.id, c);

    const spaceChar = charMap.get(32) || font.chars[0];
    const lineHeight = font.common.lineHeight;
    const scaleW = font.common.scaleW;
    const scaleH = font.common.scaleH;

    const glyphs: GlyphItem[] = [];
    let penX = 0;
    let prevChar: BMFontChar | undefined;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const ch = charMap.get(code) || (code === 32 ? spaceChar : undefined);
      if (!ch) continue;
      if (prevChar) penX += getKerning(font, prevChar.id, ch.id);
      if (ch.width * ch.height > 0) {
        glyphs.push({ position: [penX, -lineHeight], data: ch });
      }
      penX += ch.xadvance + letterSpacing;
      prevChar = ch;
    }

    const n = glyphs.length;
    const positions = new Float32Array(n * 8);
    const uvs = new Float32Array(n * 8);
    const indices = new Uint16Array(n * 6);

    for (let i = 0; i < n; i++) {
      const g = glyphs[i];
      const d = g.data;
      const u0 = d.x / scaleW;
      const v0 = (scaleH - d.y) / scaleH;
      const u1 = (d.x + d.width) / scaleW;
      const v1 = (scaleH - (d.y + d.height)) / scaleH;

      const uOff = i * 8;
      uvs[uOff + 0] = u0;
      uvs[uOff + 1] = v0;
      uvs[uOff + 2] = u0;
      uvs[uOff + 3] = v1;
      uvs[uOff + 4] = u1;
      uvs[uOff + 5] = v1;
      uvs[uOff + 6] = u1;
      uvs[uOff + 7] = v0;

      const x = g.position[0] + d.xoffset;
      const y = g.position[1] + d.yoffset;
      const w = d.width;
      const h = d.height;
      positions[uOff + 0] = x;
      positions[uOff + 1] = y;
      positions[uOff + 2] = x;
      positions[uOff + 3] = y + h;
      positions[uOff + 4] = x + w;
      positions[uOff + 5] = y + h;
      positions[uOff + 6] = x + w;
      positions[uOff + 7] = y;

      const vOff = i * 4;
      const iOff = i * 6;
      indices[iOff + 0] = vOff + 0;
      indices[iOff + 1] = vOff + 1;
      indices[iOff + 2] = vOff + 2;
      indices[iOff + 3] = vOff + 0;
      indices[iOff + 4] = vOff + 2;
      indices[iOff + 5] = vOff + 3;
    }

    this.setIndex(new BufferAttribute(indices, 1));
    this.setAttribute("position", new BufferAttribute(positions, 2));
    this.setAttribute("uv", new BufferAttribute(uvs, 2));
  }

  override computeBoundingBox() {
    if (!this.boundingBox) this.boundingBox = new Box3();
    const pos = this.attributes.position?.array as Float32Array | undefined;
    if (!pos || pos.length < 2) {
      this.boundingBox.makeEmpty();
      return;
    }
    let minX = pos[0],
      minY = pos[1],
      maxX = pos[0],
      maxY = pos[1];
    for (let i = 0; i < pos.length; i += 2) {
      minX = Math.min(minX, pos[i]);
      maxX = Math.max(maxX, pos[i]);
      minY = Math.min(minY, pos[i + 1]);
      maxY = Math.max(maxY, pos[i + 1]);
    }
    this.boundingBox.min.set(minX, minY, 0);
    this.boundingBox.max.set(maxX, maxY, 0);
  }

  override computeBoundingSphere() {
    if (!this.boundingSphere) this.boundingSphere = new Sphere();
    this.computeBoundingBox();
    this.boundingBox!.getCenter(this.boundingSphere.center);
    this.boundingSphere.radius =
      this.boundingBox!.min.distanceTo(this.boundingBox!.max) * 0.5;
  }
}

const coasterTextVert = `
varying vec2 vUv;
void main(){
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  vUv=uv;
}`;

const coasterTextFrag = `
varying vec2 vUv;
uniform float uOpacity;
uniform float uAlphaTest;
uniform vec3 uColor;
uniform sampler2D uMap;
uniform vec2 u_resolution;
float median(float r,float g,float b){
  return max(min(r,g),min(max(r,g),b));
}
float getAlpha(vec2 uv){
  vec3 s=texture2D(uMap,uv).rgb;
  float sigDist=median(s.r,s.g,s.b)-0.4;
  return clamp(sigDist/fwidth(4.0*sigDist)+0.5,0.0,1.0);
}
void main(){
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec2 texel=1.0/u_resolution;
  float alpha=getAlpha(vUv);
  float alphaDx=getAlpha(vUv+vec2(texel.x,0.0));
  float alphaDy=getAlpha(vUv+vec2(0.0,texel.y));
  vec2 bump=vec2(alphaDx,alphaDy)-alpha;
  if(alpha<uAlphaTest)discard;
  if(screenUv.x<texel.x||screenUv.x>1.0-texel.x)discard;
  gl_FragColor=vec4(bump,uOpacity*alpha,1.0);
}`;

const RT_WIDTH = 1024;
const RT_HEIGHT = Math.floor(RT_WIDTH / 8);
const ZOOM_RATIO = 5.5;
const _clearColor = new Color("#000000");

class CoasterTextController {
  text = "";
  camera2D: OrthographicCamera;
  sharedUniforms = {
    u_resolution: { value: new Vector2(RT_WIDTH, RT_HEIGHT) },
    u_map: { value: null as Texture | null },
  };

  private rt!: ReturnType<typeof fboHelper.createRenderTarget>;
  private fontDataItem!: { content: unknown };
  private fontTexture!: Texture;
  private msdfGeometry?: MSDFTextGeometry;
  private msdfMesh?: Mesh;

  constructor() {
    this.camera2D = new OrthographicCamera(-RT_WIDTH, RT_WIDTH, -RT_HEIGHT, RT_HEIGHT, 0.1, 2);
    this.camera2D.position.z = 2;
    this.camera2D.zoom = ZOOM_RATIO;
    this.camera2D.updateProjectionMatrix();
  }

  preInit() {
    this.rt = fboHelper.createRenderTarget(RT_WIDTH, RT_HEIGHT, false, false);
    this.fontDataItem = properties.loader.add("/fonts/msdf/Inter.json", { type: "json" });
    this.fontTexture = properties.loader.add<Texture>("/fonts/msdf/Inter.webp", {
      type: "texture",
    }).content;
  }

  init() {
    this.msdfGeometry = new MSDFTextGeometry({
      font: this.fontDataItem.content as BMFontData,
      text: this.text,
      letterSpacing: -0.25,
    });
    const mat = new ShaderMaterial({
      vertexShader: coasterTextVert,
      fragmentShader: coasterTextFrag,
      uniforms: {
        uOpacity: { value: 1 },
        uColor: { value: new Color("#ffffff") },
        uMap: { value: this.fontTexture },
        uThreshold: { value: 0.2 },
        uAlphaTest: { value: 0.1 },
        u_resolution: this.sharedUniforms.u_resolution,
      },
      side: 2,
      transparent: true,
    });
    this.msdfMesh = new Mesh(this.msdfGeometry, mat);
    this.msdfMesh.frustumCulled = false;
    this.updateText(this.text);
  }

  updateText(text: string) {
    this.text = text;
    if (!this.msdfMesh || !this.msdfGeometry) return;
    this.msdfGeometry.update({ text: this.text });
    this.msdfGeometry.computeBoundingBox();
    const center = new Vector3();
    this.msdfGeometry.boundingBox?.getCenter(center);
    this.msdfMesh.position.set(-center.x, -center.y, 1);

    const r = fboHelper.renderer;
    r.getClearColor(_clearColor);
    r.setClearColor("#000000");
    r.setRenderTarget(this.rt);
    r.clear();
    fboHelper.renderMesh(this.msdfMesh, this.rt, this.camera2D);
    r.setClearColor(_clearColor);
    this.sharedUniforms.u_map.value = this.rt.texture;
  }
}

export const coasterText = new CoasterTextController();

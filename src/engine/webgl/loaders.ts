import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  GLSL3,
  LinearFilter,
  LinearMipMapLinearFilter,
  LinearMipMapNearestFilter,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshNormalMaterial,
  NearestMipMapLinearFilter,
  NearestMipMapNearestFilter,
  NoColorSpace,
  Object3D,
  Points,
  PointsMaterial,
  RawShaderMaterial,
  RedFormat,
  RGBAFormat,
  RGBAIntegerFormat,
  RGBFormat,
  RGFormat,
  Sphere,
  Texture,
  UnsignedByteType,
  UnsignedIntType,
  Vector3,
} from "three";
import { browser } from "../core/browser";
import {
  AbstractLoaderItem,
  ImageLoaderItem,
  LoadOptions,
  XHRLoaderItem,
} from "../core/loader";
import { properties } from "../core/properties";
import { fboHelper } from "./fboHelper";

type TypedArrayCtor = {
  new (buffer: ArrayBuffer, byteOffset: number, length: number): Float32Array | Uint16Array | Uint32Array | Int16Array | Int8Array | Uint8Array;
  BYTES_PER_ELEMENT: number;
};

interface BufAttributeDesc {
  id: string;
  componentSize: number;
  storageType: string;
  needsPack?: boolean;
  packedComponents?: Array<{ from: number; delta: number }>;
}

interface BufSceneNodeDesc {
  name: string;
  parentIndex: number;
  vertexCount: number;
  vertexIndex: number;
  faceCount: number;
  faceIndex: number;
  position?: [number, number, number];
  quaternion?: [number, number, number, number];
  scale?: [number, number, number];
  material?: string;
  data?: Record<string, unknown>;
}

interface BufHeader {
  vertexCount: number;
  indexCount: number;
  attributes: BufAttributeDesc[];
  boundingSphere?: { center: [number, number, number]; radius: number };
  boundingBox?: { min: [number, number, number]; max: [number, number, number] };
  meshType?: "Mesh" | "LineSegments" | "Points";
  sceneData?: BufSceneNodeDesc[];
}

export class BufLoaderItem extends AbstractLoaderItem<BufferGeometry> {
  static type = "buf";
  static extensions = ["buf"];

  constructor(url: string, options: LoadOptions<BufferGeometry> = {}) {
    const resolved = options.autoMobile && browser.isMobile ? properties.getMobileUrl(url) : url;
    super(resolved, options);
    this.type = "buf";
  }

  load() {
    fetch(this.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${this.url}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        this.content = this._parseBuf(buf);
        this._onLoadComplete();
      })
      .catch((err) => {
        console.error("[BufLoaderItem]", err);
        this._onLoadComplete();
      });
  }

  private _parseBuf(buf: ArrayBuffer): BufferGeometry {
    const headerLen = new Uint32Array(buf, 0, 1)[0];
    const headerBytes = new Uint8Array(buf, 4, headerLen);
    const header = JSON.parse(new TextDecoder().decode(headerBytes)) as BufHeader;

    const vertexCount = header.vertexCount;
    const indexCount = header.indexCount;
    let offset = 4 + headerLen;

    const geometry = new BufferGeometry();
    let hasNormal = false;
    const attrOffsets: Record<string, number> = {};

    for (const attr of header.attributes) {
      const id = attr.id;
      const count = id === "indices" ? indexCount : vertexCount;
      const compSize = attr.componentSize;
      const Ctor = (window as unknown as Record<string, TypedArrayCtor>)[attr.storageType];
      const view = new Ctor(buf, offset, count * compSize);
      const bpe = Ctor.BYTES_PER_ELEMENT;

      let finalArray: BufferAttribute["array"];
      if (attr.needsPack && attr.packedComponents) {
        const packed = attr.packedComponents;
        const isSigned = attr.storageType.startsWith("Int");
        const maxRange = 1 << (bpe * 8);
        const bias = isSigned ? maxRange * 0.5 : 0;
        const inv = 1 / (maxRange - 1);
        const f32 = new Float32Array(count * compSize);
        let idx = 0;
        for (let i = 0; i < count; i++) {
          for (let j = 0; j < packed.length; j++) {
            const comp = packed[j];
            f32[idx] = (view[idx] + bias) * inv * comp.delta + comp.from;
            idx++;
          }
        }
        finalArray = f32;
      } else {
        attrOffsets[id] = offset;
        finalArray = view;
      }

      if (id === "normal") hasNormal = true;
      if (id === "indices") {
        geometry.setIndex(new BufferAttribute(finalArray, 1));
      } else {
        geometry.setAttribute(id, new BufferAttribute(finalArray, compSize));
      }

      offset += count * compSize * bpe;
    }

    if (header.boundingSphere) {
      geometry.boundingSphere = new Sphere(
        new Vector3().fromArray(header.boundingSphere.center),
        header.boundingSphere.radius
      );
    }
    if (header.boundingBox) {
      geometry.boundingBox = new Box3(
        new Vector3().fromArray(header.boundingBox.min),
        new Vector3().fromArray(header.boundingBox.max)
      );
    }

    if (header.sceneData) {
      const meshType = header.meshType;
      const nodes: Object3D[] = [];
      const root = new Object3D();
      const meshList: Object3D[] = [];
      const stride = meshType === "Mesh" ? 3 : meshType === "LineSegments" ? 2 : 1;

      for (let i = 0; i < header.sceneData.length; i++) {
        const desc = header.sceneData[i];
        let node: Object3D;

        if (!desc.vertexCount) {
          node = new Object3D();
        } else {
          const subGeom = new BufferGeometry();
          const idxAttr = geometry.index;
          if (idxAttr) {
            const ArrCtor = idxAttr.array.constructor as TypedArrayCtor;
            const bpe = ArrCtor.BYTES_PER_ELEMENT;
            const idxSlice = new ArrCtor(
              idxAttr.array.buffer as ArrayBuffer,
              desc.faceIndex * idxAttr.itemSize * bpe * stride + (attrOffsets.indices || 0),
              desc.faceCount * idxAttr.itemSize * stride
            );
            subGeom.setIndex(new BufferAttribute(idxSlice, idxAttr.itemSize));
            if (subGeom.index) {
              for (let k = 0; k < subGeom.index.array.length; k++) {
                (subGeom.index.array as Uint16Array | Uint32Array)[k] -= desc.vertexIndex;
              }
            }
          }

          for (const attrName in geometry.attributes) {
            const srcAttr = geometry.attributes[attrName];
            const ArrCtor = srcAttr.array.constructor as TypedArrayCtor;
            const bpe = ArrCtor.BYTES_PER_ELEMENT;
            const attrSlice = new ArrCtor(
              srcAttr.array.buffer as ArrayBuffer,
              desc.vertexIndex * srcAttr.itemSize * bpe + (attrOffsets[attrName] || 0),
              desc.vertexCount * srcAttr.itemSize
            );
            subGeom.setAttribute(attrName, new BufferAttribute(attrSlice, srcAttr.itemSize));
          }

          if (meshType === "Mesh") {
            node = new Mesh(subGeom, new MeshNormalMaterial({ flatShading: !hasNormal }));
          } else if (meshType === "LineSegments") {
            node = new LineSegments(subGeom, new LineBasicMaterial());
          } else {
            node = new Points(subGeom, new PointsMaterial({ sizeAttenuation: false, size: 2 }));
          }
          meshList.push(node);
        }

        if (desc.parentIndex > -1) nodes[desc.parentIndex].add(node);
        else root.add(node);

        if (desc.position) node.position.fromArray(desc.position);
        if (desc.quaternion) node.quaternion.fromArray(desc.quaternion);
        if (desc.scale) node.scale.fromArray(desc.scale);
        node.name = desc.name;
        node.userData.material = desc.material;
        if (desc.data) {
          for (const key in desc.data) node.userData[key] = desc.data[key];
        }
        nodes[i] = node;
      }

      geometry.userData.meshList = meshList;
      geometry.userData.sceneObject = root;
    }

    return geometry;
  }
}

const sogCombineFrag = `
uint pack8888(vec4 v){
  uvec4 t=uvec4(v*255.0+.5)<<uvec4(24u,16u,8u,0u);
  return t.x|t.y|t.z|t.w;
}
uint pack101010(vec3 v){
  uvec3 t=uvec3(v*1023.0)<<uvec3(20u,10u,0u);
  return t.x|t.y|t.z;
}
uint pack111110(vec3 v){
  uvec3 t=uvec3(v*vec3(2047.0,2047.0,1023.0))<<uvec3(21u,10u,0u);
  return t.x|t.y|t.z;
}
vec4 unpack8888(uint v){
  return vec4((uvec4(v)>>uvec4(24u,16u,8u,0u))&0xffu)/255.0;
}
vec3 codebookNormalize(vec3 s,vec4 codebook[64]){
  uvec3 idx=uvec3(s*255.0);
  vec3 v=vec3(codebook[idx.x>>2u][idx.x&3u],codebook[idx.y>>2u][idx.y&3u],codebook[idx.z>>2u][idx.z&3u]);
  return(v-codebook[0].x)/(codebook[63].w-codebook[0].x);
}
uniform sampler2D u_meansLTexture;
uniform sampler2D u_meansUTexture;
uniform sampler2D u_quatsTexture;
uniform sampler2D u_scalesTexture;
uniform sampler2D u_sh0Texture;
uniform sampler2D u_shNLabelsTexture;
uniform vec4 u_scalesCodebook[64];
uniform vec4 u_sh0Codebook[64];
uniform uint u_splatCount;
layout(location=0) out uvec4 packedFragColor0;
layout(location=1) out vec4 packedFragColor1;
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  vec3 meansLData=texelFetch(u_meansLTexture,xy,0).xyz;
  vec3 meansUData=texelFetch(u_meansUTexture,xy,0).xyz;
  vec4 quatsData=texelFetch(u_quatsTexture,xy,0);
  vec3 scalesData=texelFetch(u_scalesTexture,xy,0).xyz;
  vec4 sh0Data=texelFetch(u_sh0Texture,xy,0);
  vec2 shNLabelData=texelFetch(u_shNLabelsTexture,xy,0).xy;
  uint scale=pack101010(codebookNormalize(scalesData,u_scalesCodebook));
  uint sh0=pack111110(codebookNormalize(sh0Data.xyz,u_sh0Codebook));
  float alpha=sh0Data.w;
  uint qmode=uint(quatsData.w*255.0)-252u;
  packedFragColor0=uvec4(
    pack8888(vec4(meansLData,shNLabelData.x)),
    pack8888(vec4(meansUData,shNLabelData.y)),
    pack8888(vec4(quatsData.xyz,alpha)),
    (scale<<2u)|qmode
  );
  packedFragColor1=unpack8888(sh0);
}`;

const sogCombineShNFrag = `
uint pack111110(vec3 v){
  uvec3 t=uvec3(v*vec3(2047.0,2047.0,1023.0))<<uvec3(21u,10u,0u);
  return t.x|t.y|t.z;
}
vec4 unpack8888(uint v){
  return vec4((uvec4(v)>>uvec4(24u,16u,8u,0u))&0xffu)/255.0;
}
vec3 codebookNormalize(vec3 s,vec4 codebook[64]){
  uvec3 idx=uvec3(s*255.0);
  vec3 v=vec3(codebook[idx.x>>2u][idx.x&3u],codebook[idx.y>>2u][idx.y&3u],codebook[idx.z>>2u][idx.z&3u]);
  return(v-codebook[0].x)/(codebook[63].w-codebook[0].x);
}
uniform sampler2D u_shNCentroidsTexture;
uniform vec4 u_shNCodebook[64];
out vec4 packedFragColor;
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  vec3 shNData=texelFetch(u_shNCentroidsTexture,xy,0).xyz;
  packedFragColor=unpack8888(pack111110(codebookNormalize(shNData,u_shNCodebook)));
}`;

let sogCombineMaterial: RawShaderMaterial | null = null;
let sogCombineSHMaterial: RawShaderMaterial | null = null;

const unlog = (n: number) => Math.sign(n) * (Math.exp(Math.abs(n)) - 1);

export interface SogMeta {
  count?: number;
  vertex_count?: number;
  means: { mins: number[]; maxs: number[] };
  scales: { codebook: number[] };
  sh0: { codebook: number[] };
  shN?: { codebook: number[] };
}

export interface SogContent {
  meta: SogMeta;
  centers: Float32Array;
  splatTexture: Texture;
  sh0Texture: Texture;
  shNTexture?: Texture;
}

export class SogLoaderItem extends XHRLoaderItem {
  static override type = "sog";
  static override extensions = ["sog"];

  constructor(url: string, options: LoadOptions<ArrayBuffer> = {}) {
    const resolved = options.autoMobile && browser.isMobile ? properties.getMobileUrl(url) : url;
    super(resolved, options);
    this.type = "sog";
  }

  protected override _onResponseLoaded() {
    const buf = this.responseBuffer;
    if (!buf) {
      this._onLoadComplete();
      return;
    }

    const parsed = this._parseUncompressedZip(buf);
    const meta = JSON.parse(new TextDecoder().decode(parsed.meta!)) as SogMeta;

    if (!sogCombineMaterial) {
      sogCombineMaterial = fboHelper.createRawShaderMaterial({
        uniforms: {
          u_meansLTexture: { value: null },
          u_meansUTexture: { value: null },
          u_quatsTexture: { value: null },
          u_scalesTexture: { value: null },
          u_sh0Texture: { value: null },
          u_scalesCodebook: { value: null },
          u_sh0Codebook: { value: null },
          u_splatCount: { value: 0 },
          u_meansMin: { value: new Vector3() },
          u_meansMax: { value: new Vector3() },
          u_shNLabelsTexture: { value: null },
        },
        vertexShaderPrefix: fboHelper.vertexPrefix,
        fragmentShaderPrefix: fboHelper.precisionPrefix2,
        fragmentShader: sogCombineFrag,
        glslVersion: GLSL3,
      });
    }

    if (!sogCombineSHMaterial) {
      sogCombineSHMaterial = fboHelper.createRawShaderMaterial({
        uniforms: {
          u_shNCentroidsTexture: { value: null },
          u_shNCodebook: { value: null },
        },
        vertexShaderPrefix: fboHelper.vertexPrefix,
        fragmentShaderPrefix: fboHelper.precisionPrefix2,
        fragmentShader: sogCombineShNFrag,
        glslVersion: GLSL3,
      });
    }

    const count = meta.count || meta.vertex_count || 0;
    const keys = Object.keys(parsed.files);

    Promise.all(
      keys.map((k) =>
        createImageBitmap(new Blob([parsed.files[k].buffer as ArrayBuffer]), {
          premultiplyAlpha: "none",
          colorSpaceConversion: "none",
        })
      )
    )
      .then((bitmaps) => {
        const imgs: Record<string, ImageBitmap> = {};
        keys.forEach((k, idx) => {
          imgs[k] = bitmaps[idx];
        });

        const w = imgs.means_l.width;
        const h = imgs.means_l.height;
        const u = sogCombineMaterial!.uniforms;

        u.u_meansLTexture.value = fboHelper.createDataTexture(imgs.means_l, w, h, false, true);
        u.u_meansUTexture.value = fboHelper.createDataTexture(imgs.means_u, w, h, false, true);
        u.u_quatsTexture.value = fboHelper.createDataTexture(imgs.quats, w, h, false, true);
        u.u_scalesTexture.value = fboHelper.createDataTexture(imgs.scales, w, h, false, true);
        u.u_sh0Texture.value = fboHelper.createDataTexture(imgs.sh0, w, h, false, true);
        u.u_scalesCodebook.value = meta.scales.codebook;
        u.u_sh0Codebook.value = meta.sh0.codebook;
        u.u_splatCount.value = count;

        const rt = fboHelper.createRenderTarget(w, h, true, false, 0, 2);
        rt.textures[0].type = UnsignedIntType;
        rt.textures[0].format = RGBAIntegerFormat;
        rt.textures[0].internalFormat = "RGBA32UI";
        rt.textures[1].type = UnsignedByteType;
        rt.textures[1].format = RGBAFormat;
        rt.textures[1].internalFormat = "RGBA8";

        let shNTexture: Texture | undefined;
        if (meta.shN && imgs.shN_labels && imgs.shN_centroids) {
          u.u_shNLabelsTexture.value = fboHelper.createDataTexture(imgs.shN_labels, w, h, false, true);
          const cw = imgs.shN_centroids.width;
          const ch = imgs.shN_centroids.height;
          sogCombineSHMaterial!.uniforms.u_shNCentroidsTexture.value = fboHelper.createDataTexture(
            imgs.shN_centroids,
            cw,
            ch,
            false,
            true
          );
          sogCombineSHMaterial!.uniforms.u_shNCodebook.value = meta.shN.codebook;
          const shRt = fboHelper.createRenderTarget(cw, ch, true, false);
          fboHelper.render(sogCombineSHMaterial!, shRt);
          (u.u_shNLabelsTexture.value as Texture).dispose();
          (sogCombineSHMaterial!.uniforms.u_shNCentroidsTexture.value as Texture).dispose();
          shNTexture = shRt.texture;
        }

        fboHelper.render(sogCombineMaterial!, rt);
        (u.u_meansLTexture.value as Texture).dispose();
        (u.u_meansUTexture.value as Texture).dispose();
        (u.u_quatsTexture.value as Texture).dispose();
        (u.u_scalesTexture.value as Texture).dispose();
        (u.u_sh0Texture.value as Texture).dispose();

        const pixels = new Uint32Array(w * h * 4);
        fboHelper.renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);

        const centers = new Float32Array(count * 3);
        const mins = meta.means.mins;
        const maxs = meta.means.maxs;
        for (let i = 0, j = 0, p = 0; i < count; i++, j += 3, p += 4) {
          const p0 = pixels[p];
          const p1 = pixels[p + 1];
          const x = (((p1 >> 24) & 255) << 8) | ((p0 >> 24) & 255);
          const y = (((p1 >> 16) & 255) << 8) | ((p0 >> 16) & 255);
          const z = (((p1 >> 8) & 255) << 8) | ((p0 >> 8) & 255);
          centers[j + 0] = unlog(mins[0] + (x / 65535) * (maxs[0] - mins[0]));
          centers[j + 1] = unlog(mins[1] + (y / 65535) * (maxs[1] - mins[1]));
          centers[j + 2] = unlog(mins[2] + (z / 65535) * (maxs[2] - mins[2]));
        }

        const out: SogContent = {
          meta,
          centers,
          splatTexture: rt.textures[0],
          sh0Texture: rt.textures[1],
          shNTexture,
        };
        this.content = out as unknown as ArrayBuffer;
        this._onLoadComplete();
      })
      .catch((err) => {
        console.error("[SogLoaderItem]", err);
        this._onLoadComplete();
      });
  }

  private _parseUncompressedZip(buf: ArrayBuffer) {
    const view = new DataView(buf);
    const len = buf.byteLength;
    const result: { meta: Uint8Array | null; files: Record<string, Uint8Array> } = {
      meta: null,
      files: {},
    };
    const decoder = new TextDecoder();
    let eocdOffset = -1;
    const maxSearch = Math.min(len - 22, 65535);
    for (let i = 0; i < maxSearch; i++) {
      const pos = len - 22 - i;
      if (view.getUint32(pos, true) === 101010256) {
        eocdOffset = pos;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error("Invalid ZIP: No EOCD found");

    const entryCount = view.getUint16(eocdOffset + 8, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);

    for (let i = 0; i < entryCount && view.getUint32(cdOffset, true) === 33639248; i++) {
      const method = view.getUint16(cdOffset + 10, true);
      const size = view.getUint32(cdOffset + 24, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOffset = view.getUint32(cdOffset + 42, true);
      const nameBytes = new Uint8Array(buf, cdOffset + 46, nameLen);
      let fileName = decoder.decode(nameBytes);

      if (method === 0) {
        const lNameLen = view.getUint16(localOffset + 26, true);
        const lExtraLen = view.getUint16(localOffset + 28, true);
        const dataOffset = localOffset + 30 + lNameLen + lExtraLen;
        const fileBytes = new Uint8Array(buf.slice(dataOffset, dataOffset + size));
        if (fileName === "meta.json" || fileName === "info.json") {
          result.meta = fileBytes;
        } else {
          const dot = fileName.lastIndexOf(".");
          if (dot !== -1) fileName = fileName.substring(0, dot);
          result.files[fileName] = fileBytes;
        }
      } else {
        console.warn(`Skipping ${fileName}: Compressed (Method ${method})`);
      }

      cdOffset += 46 + nameLen + extraLen + commentLen;
    }

    return result;
  }
}

export class TextureLoaderItem extends AbstractLoaderItem<Texture> {
  static type = "texture";
  static extensions: string[] = [];

  constructor(url: string, options: LoadOptions<Texture> = {}) {
    const resolved = options.autoMobile && browser.isMobile ? properties.getMobileUrl(url) : url;
    const tex =
      options.content && options.content instanceof Texture
        ? options.content
        : new Texture(typeof Image !== "undefined" ? new Image() : undefined);

    tex.minFilter = options.minFilter ?? LinearMipMapLinearFilter;
    tex.magFilter = options.magFilter ?? LinearFilter;
    tex.colorSpace = options.colorSpace ?? NoColorSpace;

    switch (tex.minFilter) {
      case NearestMipMapNearestFilter:
      case NearestMipMapLinearFilter:
      case LinearMipMapNearestFilter:
      case LinearMipMapLinearFilter:
        tex.generateMipmaps = true;
        tex.anisotropy =
          options.anisotropy || properties.renderer?.capabilities.getMaxAnisotropy() || 1;
        break;
      default:
        tex.generateMipmaps = false;
    }

    tex.flipY = options.flipY === undefined ? true : options.flipY;
    if (options.wrap) {
      tex.wrapS = options.wrap;
      tex.wrapT = options.wrap;
    } else {
      if (options.wrapS) tex.wrapS = options.wrapS;
      if (options.wrapT) tex.wrapT = options.wrapT;
      if (!options.wrapS && !options.wrapT) {
        tex.wrapS = ClampToEdgeWrapping;
        tex.wrapT = ClampToEdgeWrapping;
      }
    }

    const ch = options.channel ?? 4;
    if (ch < 3 && tex.colorSpace === NoColorSpace) {
      if (ch === 1) {
        tex.format = RedFormat;
        tex.internalFormat = "R8";
      } else if (ch === 2) {
        tex.format = RGFormat;
        tex.internalFormat = "RG8";
      }
    } else if (ch === 3) {
      tex.format = RGBFormat;
      tex.internalFormat = tex.colorSpace === NoColorSpace ? "RGB8" : "SRGB8";
    }

    super(resolved, options);
    this.type = "texture";
    this.content = tex;
  }

  load() {
    const img = this.content.image as HTMLImageElement | undefined;
    if (!img) {
      this._onLoadComplete();
      return;
    }
    const done = () => {
      img.onload = null;
      img.onerror = null;
      this.content.needsUpdate = true;
      if (this.options.onPost) {
        this.options.onPost(this.content, this.loadingSignal);
      }
      this._onLoadComplete();
    };
    img.onload = done;
    img.onerror = done;
    img.src = this.url;
  }
}

export function registerWebGLLoaders() {
  properties.loader.register(BufLoaderItem as never);
  properties.loader.register(SogLoaderItem as never);
  properties.loader.register(TextureLoaderItem as never);
  properties.loader.register(ImageLoaderItem as never);
}

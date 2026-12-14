import type { MagnificationTextureFilter, MinificationTextureFilter, ColorSpace, Wrapping } from "three";
import { MinSignal } from "./signal";

export interface LoadOptions<T = unknown> {
  type?: string;
  weight?: number;
  autoMobile?: boolean;
  minFilter?: MinificationTextureFilter;
  magFilter?: MagnificationTextureFilter;
  colorSpace?: ColorSpace;
  anisotropy?: number;
  flipY?: boolean;
  wrap?: Wrapping;
  wrapS?: Wrapping;
  wrapT?: Wrapping;
  channel?: number;
  content?: T;
  responseType?: XMLHttpRequestResponseType;
  loadFunc?: (url: string, done: (result: T) => void, loadingSignal?: MinSignal<[number]>) => void;
  onLoad?: (content: T) => void;
  onPost?: (content: T, loadingSignal: MinSignal<[number]>) => void;
}

export interface LoaderItemBase<T = unknown> {
  url: string;
  type: string;
  weight: number;
  isLoaded: boolean;
  progress: number;
  content: T;
  options: LoadOptions<T>;
  loadingSignal: MinSignal<[number]>;
  onCompleteCallbacks: Array<(content: T) => void>;
  load(): void;
  _onLoadComplete(): void;
}

export interface LoaderItemConstructor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (url: string, options: LoadOptions<any>): LoaderItemBase<any>;
  type: string;
  extensions: string[];
}

export class AbstractLoaderItem<T = unknown> implements LoaderItemBase<T> {
  url: string;
  type = "image";
  weight: number;
  isLoaded = false;
  progress = 0;
  content: T;
  options: LoadOptions<T>;
  loadingSignal = new MinSignal<[number]>();
  onCompleteCallbacks: Array<(content: T) => void> = [];

  constructor(url: string, options: LoadOptions<T> = {}) {
    this.url = url;
    this.options = options;
    this.weight = options.weight ?? 1;
    this.content = options.content as T;
    if (options.onLoad) {
      this.onCompleteCallbacks.push(options.onLoad);
    }
  }

  load() {}

  _onLoadComplete() {
    this.isLoaded = true;
    this.progress = 1;
    for (const cb of this.onCompleteCallbacks) {
      cb(this.content);
    }
  }
}

export class ImageLoaderItem extends AbstractLoaderItem<HTMLImageElement> {
  static type = "image";
  static extensions = ["jpg", "jpeg", "png", "webp", "gif", "avif"];

  constructor(url: string, options: LoadOptions<HTMLImageElement> = {}) {
    super(url, options);
    this.type = "image";
    this.content = options.content || (typeof Image !== "undefined" ? new Image() : (null as unknown as HTMLImageElement));
  }

  load() {
    const img = this.content;
    if (!img) {
      this._onLoadComplete();
      return;
    }
    const done = () => {
      img.onload = null;
      img.onerror = null;
      this._onLoadComplete();
    };
    img.onload = done;
    img.onerror = done;
    img.src = this.url;
  }
}

export class XHRLoaderItem extends AbstractLoaderItem<ArrayBuffer> {
  static type = "xhr";
  static extensions: string[] = [];
  protected responseBuffer: ArrayBuffer | null = null;

  constructor(url: string, options: LoadOptions<ArrayBuffer> = {}) {
    super(url, options);
    this.type = "xhr";
  }

  load() {
    fetch(this.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${this.url}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        this.responseBuffer = buf;
        this._onResponseLoaded();
      })
      .catch((err) => {
        console.error("[Loader]", err);
        this._onLoadComplete();
      });
  }

  protected _onResponseLoaded() {
    this.content = this.responseBuffer as ArrayBuffer;
    this._onLoadComplete();
  }
}

export class AnyLoaderItem<T = unknown> extends AbstractLoaderItem<T> {
  static type = "any";
  static extensions: string[] = [];

  constructor(url: string, options: LoadOptions<T> = {}) {
    super(url, options);
    this.type = "any";
  }

  load() {
    if (!this.options.loadFunc) {
      this._onLoadComplete();
      return;
    }
    this.options.loadFunc(
      this.url,
      (res: T) => {
        this.content = res;
        this._onLoadComplete();
      },
      this.loadingSignal
    );
  }
}

export class JsonLoaderItem extends AbstractLoaderItem<unknown> {
  static type = "json";
  static extensions = ["json"];

  constructor(url: string, options: LoadOptions<unknown> = {}) {
    super(url, options);
    this.type = "json";
  }

  load() {
    fetch(this.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${this.url}`);
        return res.json();
      })
      .then((data) => {
        this.content = data;
        this._onLoadComplete();
      })
      .catch((err) => {
        console.error("[JsonLoaderItem]", err);
        this._onLoadComplete();
      });
  }
}

export class AssetLoader {
  private _types = new Map<string, LoaderItemConstructor>();
  private _extMap = new Map<string, LoaderItemConstructor>();
  private _queue: LoaderItemBase[] = [];
  private _cache = new Map<string, LoaderItemBase>();
  private _started = false;
  private _progressCallbacks: Array<(percent: number) => void> = [];

  constructor() {
    this.register(ImageLoaderItem);
    this.register(XHRLoaderItem);
    this.register(AnyLoaderItem);
    this.register(JsonLoaderItem);
  }

  register(cls: LoaderItemConstructor) {
    this._types.set(cls.type, cls);
    for (const ext of cls.extensions) {
      this._extMap.set(ext.toLowerCase(), cls);
    }
  }

  private _resolveClass(url: string, type?: string): LoaderItemConstructor {
    if (type && this._types.has(type)) {
      return this._types.get(type)!;
    }
    const clean = url.split("?")[0].split("#")[0];
    const ext = clean.includes(".") ? clean.split(".").pop()!.toLowerCase() : "";
    if (ext && this._extMap.has(ext)) {
      return this._extMap.get(ext)!;
    }
    return ImageLoaderItem;
  }

  private _createItem<T>(url: string, options: LoadOptions<T>): LoaderItemBase<T> {
    const cacheKey = `${options.type || "auto"}:${url}`;
    const existing = this._cache.get(cacheKey);
    if (existing) {
      if (options.onLoad) {
        if (existing.isLoaded) options.onLoad(existing.content as T);
        else existing.onCompleteCallbacks.push(options.onLoad as (c: unknown) => void);
      }
      return existing as LoaderItemBase<T>;
    }
    const Ctor = this._resolveClass(url, options.type);
    const item = new Ctor(url, options) as LoaderItemBase<T>;
    this._cache.set(cacheKey, item as LoaderItemBase);
    return item;
  }

  add<T = unknown>(url: string, options: LoadOptions<T> = {}): LoaderItemBase<T> {
    const item = this._createItem(url, options);
    const baseItem = item as LoaderItemBase;
    if (!item.isLoaded && !this._queue.includes(baseItem)) {
      this._queue.push(baseItem);
      if (this._started) {
        this._startItem(baseItem);
      }
    }
    return item;
  }

  load<T = unknown>(url: string, options: LoadOptions<T> = {}): LoaderItemBase<T> {
    const item = this._createItem(url, options);
    if (!item.isLoaded) {
      this._startItem(item as LoaderItemBase);
    }
    return item;
  }

  get<T = unknown>(url: string, options: LoadOptions<T> = {}): LoaderItemBase<T> {
    return this.load(url, options);
  }

  private _startItem(item: LoaderItemBase) {
    const prevComplete = item._onLoadComplete.bind(item);
    let completed = false;
    item._onLoadComplete = () => {
      if (completed) return;
      completed = true;
      prevComplete();
      this._emitProgress();
    };
    item.loadingSignal.add((p: number) => {
      item.progress = p;
      this._emitProgress();
    });
    item.load();
  }

  private _emitProgress() {
    let totalWeight = 0;
    let loadedWeight = 0;
    for (const item of this._queue) {
      totalWeight += item.weight;
      loadedWeight += item.weight * (item.isLoaded ? 1 : item.progress);
    }
    const pct = totalWeight > 0 ? loadedWeight / totalWeight : 1;
    for (const cb of this._progressCallbacks) {
      cb(pct);
    }
  }

  start(onProgress?: (percent: number) => void) {
    if (onProgress) this._progressCallbacks.push(onProgress);
    this._started = true;
    const pending = this._queue.filter((i) => !i.isLoaded);
    if (pending.length === 0) {
      this._emitProgress();
      return;
    }
    for (const item of pending) {
      this._startItem(item);
    }
  }

  reset() {
    this._queue.length = 0;
    this._cache.clear();
    this._progressCallbacks.length = 0;
    this._started = false;
  }
}

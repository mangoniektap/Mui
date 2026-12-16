/** @file 将 GLSL 算出的三通道位移交给浏览器合成器，折射实时页面背景。 */
import { Fragment, useEffect, useId, useRef } from "react";

const channels = ["r", "g", "b"] as const;
// 保留采样透明度，避免裁切后的透明背景在通道合成时变成黑色。
const matrices = [
  "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
];

type BackdropFrame<Geometry> = {
  key: string;
  width: number;
  height: number;
  scale: number;
  frostBlur: number;
  geometry?: { viewport: string; shape: Geometry };
  draw: (canvas: HTMLCanvasElement, channel: number) => void;
  onPresented?: () => void;
};

/** 同步前台或备用滤镜的位移幅度和斜面扩散。 */
function setFilterOptics(filter: SVGFilterElement, scale: number, strength: number) {
  const value = String(scale);
  for (const map of filter.querySelectorAll("feDisplacementMap")) map.setAttribute("scale", value);
  for (const alpha of filter.querySelectorAll("feFuncA")) alpha.setAttribute("slope", String(strength));
}

/** 在浏览器内部组合三通道，Canvas 只传位移和轮廓，不传页面像素。 */
export function useBackdropGlass<Geometry>(enabled: boolean, diffuseEdges: boolean, frosted: boolean) {
  const filterId = "mui-segment-backdrop-" + useId();
  const filters = useRef<Array<SVGFilterElement | null>>([null, null]);
  const surfaceRef = useRef<HTMLSpanElement>(null);
  const state = useRef({
    urls: new Set<string>(),
    canvas: null as HTMLCanvasElement | null,
    pending: false,
    strength: 0,
    front: null as number | null,
    frontGeometry: undefined as Geometry | undefined,
    frontSize: "",
    requestedSize: "",
    frontScale: 0,
    appliedScale: 0,
    supported: undefined as boolean | undefined,
    key: "",
    generation: 0,
  });

  useEffect(() => {
    const surface = surfaceRef.current;
    return () => {
      const current = state.current;
      current.generation++;
      current.pending = false;
      current.strength = 0;
      current.front = null;
      current.frontGeometry = undefined;
      current.frontSize = "";
      current.requestedSize = "";
      current.key = "";
      surface?.style.removeProperty("backdrop-filter");
      current.urls.forEach((url) => URL.revokeObjectURL(url));
      current.urls.clear();
    };
  }, [enabled, diffuseEdges, frosted]);

  function clear() {
    if (state.current.strength === 0) return;
    state.current.strength = 0;
    syncFront();
  }

  function filterValue(buffer: number) {
    return `url("#${filterId}-${buffer}")`;
  }

  /** 可见透镜使用滤镜已经呈现的轮廓，和三通道位移在同一帧生效。 */
  function presentedGeometry() {
    const current = state.current;
    if (current.strength > 0 && current.frontSize === current.requestedSize) {
      return current.frontGeometry;
    }
  }

  /** 灰档撤下滤镜，切档时在同一张位移图上推进折射强度。 */
  function syncFront() {
    const current = state.current;
    const surface = surfaceRef.current;
    if (!surface || current.front === null) return;
    if (current.strength === 0 || current.frontSize !== current.requestedSize) {
      surface.style.removeProperty("backdrop-filter");
      return;
    }
    const filter = filters.current[current.front];
    if (!filter) return;
    const scale = current.frontScale * current.strength;
    if (current.appliedScale !== scale) {
      setFilterOptics(filter, scale, current.strength);
      current.appliedScale = scale;
    }
    const value = filterValue(current.front);
    if (surface.style.backdropFilter !== value) surface.style.backdropFilter = value;
  }

  /** 先准备备用滤镜的三通道，再一次切换，期间持续显示当前完整滤镜。 */
  function publish(frame: BackdropFrame<Geometry>, strength = 1) {
    const current = state.current;
    const surface = surfaceRef.current;
    const back = current.front === 0 ? 1 : 0;
    const filter = filters.current[back];
    if (!filter || !surface) return;
    if (!(current.supported ??= CSS.supports("backdrop-filter", filterValue(back)))) return;
    const size = frame.geometry?.viewport ?? "";
    if (current.strength !== strength || current.requestedSize !== size) {
      current.strength = strength;
      current.requestedSize = size;
      syncFront();
    }
    if (current.pending || frame.key === current.key) return;

    const canvas = (current.canvas ??= document.createElement("canvas"));
    if (canvas.width !== frame.width) canvas.width = frame.width;
    if (canvas.height !== frame.height) canvas.height = frame.height;
    const generation = current.generation;
    current.pending = true;

    const snapshots = channels.map((_, channel) => {
      frame.draw(canvas, channel);
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    });
    void Promise.all(snapshots).then(async (blobs) => {
      if (generation !== current.generation) return;
      const maps = blobs.filter((blob): blob is Blob => blob !== null);
      const nextUrls = maps.map((blob) => {
        const url = URL.createObjectURL(blob);
        current.urls.add(url);
        return url;
      });
      const ready = maps.length === channels.length && await Promise.all(nextUrls.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
      })).then(() => true, () => false);

      if (generation !== current.generation) return;
      if (!ready) {
        for (const url of nextUrls) {
          URL.revokeObjectURL(url);
          current.urls.delete(url);
        }
        current.pending = false;
        return;
      }

      const previousUrls: string[] = [];
      filter.setAttribute("width", String(frame.width));
      filter.setAttribute("height", String(frame.height));
      filter.querySelectorAll("feImage").forEach((image, index) => {
        const previous = image.getAttribute("href");
        if (previous) previousUrls.push(previous);
        image.setAttribute("width", String(frame.width));
        image.setAttribute("height", String(frame.height));
        image.setAttribute("href", nextUrls[index]);
      });
      filter.querySelector('[result="frost"]')?.setAttribute("stdDeviation", String(frame.frostBlur));
      const preparedScale = frame.scale * current.strength;
      setFilterOptics(filter, preparedScale, current.strength);
      // 让 SVG 消费者有一次完整的渲染机会处理已经解码的图，再切换可见层。
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (generation !== current.generation) return;
        current.front = back;
        current.frontGeometry = frame.geometry?.shape;
        current.frontSize = size;
        current.frontScale = frame.scale;
        current.appliedScale = preparedScale;
        current.key = frame.key;
        current.pending = false;
        syncFront();
        frame.onPresented?.();
        for (const url of previousUrls) {
          URL.revokeObjectURL(url);
          current.urls.delete(url);
        }
      }));
    });
  }

  const layer = enabled && (
    <>
      <svg width={0} height={0} aria-hidden="true" className="absolute pointer-events-none">
        <defs>
          {[0, 1].map((buffer) => (
            <filter key={buffer} ref={(element) => { filters.current[buffer] = element; }}
              id={`${filterId}-${buffer}`} x={0} y={0} filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
              {channels.map((channel, index) => (
                <Fragment key={channel}>
                  <feImage x={0} y={0} preserveAspectRatio="none" result={"map-" + channel} />
                  <feDisplacementMap in="SourceGraphic" in2={"map-" + channel} result={"warp-" + channel}
                    xChannelSelector="R" yChannelSelector="G" />
                  <feColorMatrix in={"warp-" + channel} values={matrices[index]} result={channel} />
                </Fragment>
              ))}
              <feBlend in="r" in2="g" mode="screen" result="rg" />
              <feBlend in="rg" in2="b" mode="screen" result="rgb" />
              {frosted && (
                <>
                  {/* 位移图 R 的蓝通道只在斜面保留清晰采样，文字始终在滤镜外。 */}
                  <feGaussianBlur in="rgb" stdDeviation={0} edgeMode="duplicate" result="frost" />
                  <feColorMatrix in="map-r" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="bevel" />
                  <feComposite in="rgb" in2="bevel" operator="in" result="sharp" />
                  <feComposite in="sharp" in2="frost" operator="over" result="frosted" />
                </>
              )}
              {diffuseEdges && !frosted && (
                <>
                  <feColorMatrix in="map-g" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="edge-opacity" />
                  <feComponentTransfer in="edge-opacity" result="edge-amount">
                    <feFuncA type="linear" slope={0} />
                  </feComponentTransfer>
                  <feGaussianBlur in="rgb" stdDeviation={1} result="spread" />
                  <feComposite in="spread" in2="edge-amount" operator="in" result="edge-spread" />
                  <feComposite in="edge-spread" in2="rgb" operator="over" result="diffused" />
                  {/* Multiply the refracted backdrop by a local gain, preserving its hue. */}
                  <feColorMatrix in="map-b" values="0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 1 0 0" result="rim-mask" />
                  <feComponentTransfer in="rim-mask" result="rim-light">
                    <feFuncA type="linear" slope={0} />
                  </feComponentTransfer>
                  <feComposite in="diffused" in2="rim-light" operator="arithmetic" k1={0.22} k2={1} result="reflected" />
                </>
              )}
              <feComposite in={frosted ? "frosted" : diffuseEdges ? "reflected" : "rgb"} in2="map-r" operator="in" />
            </filter>
          ))}
        </defs>
      </svg>
      <span ref={surfaceRef} style={{ maskImage: "var(--glass-surface-mask, none)" }} aria-hidden="true" className="absolute inset-0 pointer-events-none" />
    </>
  );
  return { layer, publish, clear, presentedGeometry };
}

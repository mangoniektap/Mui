/**
 * @file 管理壁纸画布的 WebGPU 资源、帧调度和尺寸。
 */

// TypeScript 的 DOM 声明尚未包含 GPU 资源用途常量。
const BUFFER_UNIFORM = 0x0040;
const BUFFER_COPY_DST = 0x0008;
const TEXTURE_COPY_DST = 0x02;
const TEXTURE_BINDING = 0x04;
const TEXTURE_STORAGE_BINDING = 0x08;
const TEXTURE_RENDER_ATTACHMENT = 0x10;

type WallpaperRenderStatus = {
  ready: boolean;
  canAnimate: boolean;
};

/**
 * @brief 启动壁纸渲染。异步初始化期间保留海报，只有首帧完成后才显示画布。
 * @param canvas React 管理的绘图区。
 * @param artwork 同时用作回退海报与 GPU 纹理的图像。
 * @param shaderSource 当前预设的 WGSL 源码。
 * @param setStatus 报告首帧和动效的可用性。
 * @param layersUrl 可选的独立图层纹理，供分层合成使用。
 * @returns 用于切换动效和释放资源的控制器。
 */
export function createWallpaperRenderer(
  canvas: HTMLCanvasElement,
  artwork: HTMLImageElement,
  shaderSource: string,
  setStatus: (status: WallpaperRenderStatus) => void,
  layersUrl?: string,
) {
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Scene 的五个有效数值之后保留 uniform 对齐空间。
  const values = new Float32Array(8);
  let disposed = false;
  let ready = false;
  let animated = false;
  let animationIntensity = 1;
  let device: GPUDevice | undefined;
  let context: GPUCanvasContext | undefined;
  let uniforms: GPUBuffer | undefined;
  let painting: GPUTexture | undefined;
  let strokeField: GPUTexture | undefined;
  let artworkLayers: GPUTexture | undefined;
  let drawFrame: ((timestamp: number, moving: boolean) => boolean) | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let frame: number | undefined;
  let lastTimestamp: number | undefined;
  let elapsed = 0;

  function stopFrame() {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
    lastTimestamp = undefined;
  }

  function scheduleFrame() {
    if (drawFrame && frame === undefined && !document.hidden) {
      frame = window.requestAnimationFrame(render);
    }
  }

  function render(timestamp: number) {
    frame = undefined;
    if (!drawFrame || document.hidden) return;
    try {
      const moving = animated && animationIntensity > 0 && !motionPreference.matches;
      if (!moving) elapsed = 0;
      if (drawFrame(timestamp, moving) && moving) scheduleFrame();
    } catch (error) {
      fail(error);
    }
  }

  function syncMotion() {
    stopFrame();
    scheduleFrame();
  }

  function reportStatus() {
    setStatus({ ready, canAnimate: ready && !motionPreference.matches });
  }

  function updateMotionPreference() {
    syncMotion();
    reportStatus();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopFrame();
    drawFrame = undefined;
    resizeObserver?.disconnect();
    motionPreference.removeEventListener("change", updateMotionPreference);
    document.removeEventListener("visibilitychange", syncMotion);
    window.removeEventListener("resize", scheduleFrame);
    device?.removeEventListener("uncapturederror", onGpuError);
    context?.unconfigure();
    uniforms?.destroy();
    painting?.destroy();
    strokeField?.destroy();
    artworkLayers?.destroy();
    device?.destroy();
  }

  function fail(error?: unknown) {
    if (disposed) return;
    dispose();
    ready = false;
    reportStatus();
    if (error) console.error("Mwallpaper WebGPU", error);
  }

  function onGpuError(event: GPUUncapturedErrorEvent) {
    event.preventDefault();
    fail(event.error);
  }

  async function initialize() {
    const gpu = navigator.gpu;
    const adapter = await gpu?.requestAdapter();
    if (!adapter || disposed) return;
    const acquiredDevice = await adapter.requestDevice();
    if (disposed) {
      acquiredDevice.destroy();
      return;
    }
    device = acquiredDevice;
    void acquiredDevice.lost.then(() => fail());
    acquiredDevice.addEventListener("uncapturederror", onGpuError);

    const format = gpu.getPreferredCanvasFormat();
    const shader = acquiredDevice.createShaderModule({ code: shaderSource });
    const layerImage = layersUrl ? new Image() : undefined;
    if (layerImage && layersUrl) layerImage.src = layersUrl;
    const [pipeline, tracePipeline] = await Promise.all([
      acquiredDevice.createRenderPipelineAsync({
        layout: "auto",
        vertex: { module: shader, entryPoint: "vertexMain" },
        fragment: { module: shader, entryPoint: "fragmentMain", targets: [{ format }] },
        primitive: { topology: "triangle-list" },
      }),
      acquiredDevice.createComputePipelineAsync({
        layout: "auto",
        compute: { module: shader, entryPoint: "traceStrokes" },
      }),
      artwork.decode(),
      layerImage?.decode(),
    ]);
    if (disposed) return;

    const gpuContext = canvas.getContext("webgpu") as GPUCanvasContext | null;
    if (!gpuContext) {
      fail();
      return;
    }
    context = gpuContext;
    gpuContext.configure({ device: acquiredDevice, format, alphaMode: "opaque" });
    const sceneUniforms = acquiredDevice.createBuffer({
      size: values.byteLength,
      usage: BUFFER_UNIFORM | BUFFER_COPY_DST,
    });
    uniforms = sceneUniforms;
    const imageSize = { width: artwork.naturalWidth, height: artwork.naturalHeight };
    const texture = acquiredDevice.createTexture({
      size: imageSize,
      format: "rgba8unorm",
      mipLevelCount: 2,
      usage: TEXTURE_COPY_DST | TEXTURE_BINDING | TEXTURE_STORAGE_BINDING | TEXTURE_RENDER_ATTACHMENT,
    });
    painting = texture;
    acquiredDevice.queue.copyExternalImageToTexture({ source: artwork }, { texture }, imageSize);
    const sampler = acquiredDevice.createSampler({ magFilter: "linear", minFilter: "linear" });
    const paintingView = texture.createView();
    const fieldWidth = Math.max(1, Math.floor(imageSize.width / 2));
    const fieldHeight = Math.max(1, Math.floor(imageSize.height / 2));
    const fieldTexture = acquiredDevice.createTexture({
      size: { width: fieldWidth, height: fieldHeight },
      format: "rgba8unorm",
      usage: TEXTURE_BINDING | TEXTURE_STORAGE_BINDING,
    });
    strokeField = fieldTexture;
    const fieldView = fieldTexture.createView();
    const traceBindings = acquiredDevice.createBindGroup({
      layout: tracePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 1, resource: texture.createView({ baseMipLevel: 0, mipLevelCount: 1 }) },
        { binding: 4, resource: fieldView },
        { binding: 5, resource: texture.createView({ baseMipLevel: 1, mipLevelCount: 1 }) },
      ],
    });
    const traceEncoder = acquiredDevice.createCommandEncoder();
    const tracePass = traceEncoder.beginComputePass();
    tracePass.setPipeline(tracePipeline);
    tracePass.setBindGroup(0, traceBindings);
    tracePass.dispatchWorkgroups(Math.ceil(fieldWidth / 8), Math.ceil(fieldHeight / 8));
    tracePass.end();
    acquiredDevice.queue.submit([traceEncoder.finish()]);

    const renderEntries: GPUBindGroupEntry[] = [
      { binding: 0, resource: { buffer: sceneUniforms } },
      { binding: 1, resource: paintingView },
      { binding: 2, resource: sampler },
      { binding: 3, resource: fieldView },
    ];
    if (layerImage) {
      const size = { width: layerImage.naturalWidth, height: layerImage.naturalHeight };
      artworkLayers = acquiredDevice.createTexture({
        size,
        format: "rgba8unorm",
        usage: TEXTURE_COPY_DST | TEXTURE_BINDING | TEXTURE_RENDER_ATTACHMENT,
      });
      acquiredDevice.queue.copyExternalImageToTexture(
        { source: layerImage },
        { texture: artworkLayers, premultipliedAlpha: true },
        size,
      );
      renderEntries.push({ binding: 6, resource: artworkLayers.createView() });
    }
    const bindings = acquiredDevice.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: renderEntries });
    values[3] = imageSize.width / imageSize.height;

    let hasSubmitted = false;
    let cssWidth = canvas.clientWidth;
    let cssHeight = canvas.clientHeight;
    const maxDimension = acquiredDevice.limits.maxTextureDimension2D;

    drawFrame = (timestamp, moving) => {
      if (!cssWidth || !cssHeight) return false;
      const pixelRatio = Math.min(window.devicePixelRatio, 2, maxDimension / Math.max(cssWidth, cssHeight));
      const width = Math.max(1, Math.round(cssWidth * pixelRatio));
      const height = Math.max(1, Math.round(cssHeight * pixelRatio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;

      if (moving) {
        if (lastTimestamp !== undefined) elapsed += Math.min((timestamp - lastTimestamp) / 1000, 0.1);
        lastTimestamp = timestamp;
      }
      values[0] = width;
      values[1] = height;
      values[2] = elapsed;
      values[4] = animationIntensity;
      acquiredDevice.queue.writeBuffer(sceneUniforms, 0, values);

      const encoder = acquiredDevice.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: gpuContext.getCurrentTexture().createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 1],
        }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindings);
      pass.draw(3);
      pass.end();
      acquiredDevice.queue.submit([encoder.finish()]);
      if (!hasSubmitted) {
        hasSubmitted = true;
        void acquiredDevice.queue.onSubmittedWorkDone().then(() => {
          if (!disposed) {
            ready = true;
            reportStatus();
          }
        }).catch(fail);
      }
      return true;
    };

    resizeObserver = new ResizeObserver(([entry]) => {
      cssWidth = entry.contentRect.width;
      cssHeight = entry.contentRect.height;
      if (!cssWidth || !cssHeight) stopFrame();
      scheduleFrame();
    });
    resizeObserver.observe(canvas);
    motionPreference.addEventListener("change", updateMotionPreference);
    document.addEventListener("visibilitychange", syncMotion);
    window.addEventListener("resize", scheduleFrame);
    scheduleFrame();
  }

  void initialize().catch(fail);

  return {
    setMotion(nextAnimated: boolean, nextIntensity: number) {
      const wasMoving = animated && animationIntensity > 0;
      animated = nextAnimated;
      animationIntensity = Number.isFinite(nextIntensity) ? Math.min(4, Math.max(0, nextIntensity)) : 1;
      if (wasMoving !== (animated && animationIntensity > 0)) syncMotion();
    },
    dispose,
  };
}

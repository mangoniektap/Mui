/**
 * @file 提供带静态海报回退的 WebGPU 壁纸组件。
 */

import { useEffect, useEffectEvent, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { createWallpaperRenderer } from "./mwallpaper/renderer";
import artworkShader from "./mwallpaper/artwork.wgsl?raw";
import celestialGateShader from "./mwallpaper/celestial-gate.wgsl?raw";
import coastalDuskShader from "./mwallpaper/coastal-dusk.wgsl?raw";
import inkLandscapeShader from "./mwallpaper/ink-landscape.wgsl?raw";
import starryNightShader from "./mwallpaper/starry-night.wgsl?raw";

const wallpapers = {
  "starry-night": {
    shader: `${artworkShader}\n${starryNightShader}`,
    poster: new URL("./mwallpaper/starry-night.webp", import.meta.url).href,
    background: "bg-[#101d40]",
    colorFilter: "saturate(1.32) contrast(1.05) brightness(1.065)",
    animationIntensity: 4,
  },
  "ink-landscape": {
    shader: `${artworkShader}\n${inkLandscapeShader}`,
    poster: new URL("./mwallpaper/ink-landscape.webp", import.meta.url).href,
    layers: new URL("./mwallpaper/ink-pine-layers.webp", import.meta.url).href,
    background: "bg-[#eadac0]",
    colorFilter: "none",
    animationIntensity: 2.2,
  },
  "celestial-gate": {
    shader: `${artworkShader}\n${celestialGateShader}`,
    poster: new URL("./mwallpaper/celestial-gate.webp", import.meta.url).href,
    background: "bg-[#9bb8b6]",
    colorFilter: "none",
    animationIntensity: 1.8,
  },
  "coastal-dusk": {
    shader: `${artworkShader}\n${coastalDuskShader}`,
    poster: new URL("./mwallpaper/coastal-dusk.webp", import.meta.url).href,
    layers: new URL("./mwallpaper/coastal-dusk-regions.webp", import.meta.url).href,
    background: "bg-[#374858]",
    colorFilter: "none",
    animationIntensity: 1,
  },
};

export type MwallpaperVariant = keyof typeof wallpapers;

export type MwallpaperProps = {
  variant?: MwallpaperVariant;
  animated?: boolean;
  animationIntensity?: number;
  className?: string;
  "aria-label"?: string;
  onAnimationAvailabilityChange?: (available: boolean) => void;
};

/**
 * @brief 将所选壁纸渲染到响应式画布。提供名称时按图像呈现，否则作为装饰。
 */
export function Mwallpaper({
  variant = "starry-night",
  animated = false,
  animationIntensity = wallpapers[variant].animationIntensity,
  className,
  "aria-label": label,
  onAnimationAvailabilityChange,
}: MwallpaperProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const artwork = useRef<HTMLImageElement>(null);
  const renderer = useRef<ReturnType<typeof createWallpaperRenderer> | undefined>(undefined);
  const [renderStatus, setRenderStatus] = useState<{
    variant: MwallpaperVariant;
    ready: boolean;
    canAnimate: boolean;
  }>();
  const preset = wallpapers[variant];
  const { shader, poster, background, colorFilter } = preset;
  const layers = "layers" in preset ? preset.layers : undefined;
  const ready = renderStatus?.variant === variant && renderStatus.ready;
  const canAnimate = renderStatus?.variant === variant && renderStatus.canAnimate;
  const reportAvailability = useEffectEvent((available: boolean) => {
    onAnimationAvailabilityChange?.(available);
  });

  useEffect(() => {
    if (!canvas.current || !artwork.current) return;
    setRenderStatus({ variant, ready: false, canAnimate: false });
    const current = createWallpaperRenderer(
      canvas.current,
      artwork.current,
      shader,
      (status) => setRenderStatus({ variant, ...status }),
      layers,
    );
    renderer.current = current;
    return () => {
      current.dispose();
      renderer.current = undefined;
    };
  }, [variant, poster, shader, layers]);

  useEffect(() => {
    renderer.current?.setMotion(animated, animationIntensity);
  }, [animated, animationIntensity, poster, shader]);

  useEffect(() => {
    reportAvailability(canAnimate);
  }, [canAnimate]);

  return (
    <div
      className={cn("relative aspect-video w-full overflow-hidden", background, className)}
      data-slot="mwallpaper"
      data-renderer={ready ? "webgpu" : "poster"}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div className="pointer-events-none absolute inset-0" style={{ filter: colorFilter }}>
        <img
          ref={artwork}
          src={poster}
          alt=""
          draggable={false}
          hidden={ready}
          className="absolute inset-0 size-full object-cover"
        />
        <canvas
          ref={canvas}
          aria-hidden="true"
          className={cn("absolute inset-0 size-full", !ready && "invisible")}
        />
      </div>
    </div>
  );
}

import type { MwallpaperVariant } from "@/components/ui/mwallpaper";

/** 壁纸入口的锚点、画名及图像描述。 */
export const wallpaperPreviews = [
  {
    id: "starry-night",
    label: "星涡",
    description: "梵高《星夜》，蓝色旋涡夜空下有星月、柏树与山间村庄",
  },
  {
    id: "ink-landscape",
    label: "烟岚",
    description: "水墨山水，松崖上有古亭，晨雾绕过远山，江面上停着一叶小舟",
  },
  {
    id: "celestial-gate",
    label: "天阙",
    description: "玉石天门横跨云海，赤柱托着金檐，长阶通往远处悬空的殿宇",
  },
  {
    id: "coastal-dusk",
    label: "暮潮",
    description: "写实海岸，草坡与礁石沿峭壁伸向远处岛屿，海面映着日月的光",
  },
] satisfies { id: MwallpaperVariant; label: string; description: string }[];

import { SurfaceLens } from "./surface-lens"
import "../presets/bar.css"
import "./bar-glass.css"

export function BarGlass({ bottom }: { bottom: boolean }) {
  return <SurfaceLens shape="square" className={bottom ? "mui-bar-glass mui-bar-bottom" : "mui-bar-glass"} />
}

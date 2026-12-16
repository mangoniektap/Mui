import "../presets/button.css"
import * as React from "react"
import { createGlassPressMotion } from "./glass-press-motion"
import { glassGrowth, useGlassEnvironment } from "./glass-environment"
import { SurfaceLens } from "./surface-lens"
import "./button-glass.css"

export function useButtonGlass(ref: React.RefObject<HTMLElement|null>, variant:string|null, disabled?: boolean) {
  const kind = variant === "default" || variant === "secondary" || variant === "outline" || variant === "destructive" ? variant : undefined
  useGlassEnvironment(ref,kind)
  React.useLayoutEffect(() => {
    const host = ref.current
    if (!host || !kind || disabled) return
    const grouped = !!host.closest('[data-slot="button-group"]')
    const reduce = matchMedia("(prefers-reduced-motion: reduce)")
    const motion = createGlassPressMotion(p => {
      const scale = grouped || reduce.matches ? 0 : Math.min(.24,20/Math.max(1,host.offsetWidth))*p
      host.style.setProperty("--button-press",String(p))
      host.style.setProperty("--button-scale",String(1+scale))
      glassGrowth(host,scale)
    })
    let pointer: number | "key" | undefined
    function press(id:number|"key") {
      if (pointer !== undefined || !host || host.matches(":disabled,[aria-disabled=true]")) return
      pointer = id
      motion.press()
    }
    const down = (e:PointerEvent) => { if (e.isPrimary && !e.button) press(e.pointerId) }
    const key = (e:KeyboardEvent) => { if (!e.repeat && (e.key === " " || e.key === "Enter")) press("key") }
    const up = (e:PointerEvent|KeyboardEvent) => {
      if (pointer !== ("pointerId" in e ? e.pointerId : "key")) return
      pointer = undefined
      motion.release()
    }
    const cancel = () => { pointer = undefined; motion.cancel() }
    host.addEventListener("pointerdown",down)
    host.addEventListener("keydown",key)
    window.addEventListener("keyup",up,true)
    window.addEventListener("pointerup",up,true)
    window.addEventListener("pointercancel",cancel,true)
    window.addEventListener("blur",cancel)
    return () => {
      motion.dispose()
      glassGrowth(host,0)
      host.style.removeProperty("--button-press")
      host.style.removeProperty("--button-scale")
      host.removeEventListener("pointerdown",down)
      host.removeEventListener("keydown",key)
      window.removeEventListener("keyup",up,true)
      window.removeEventListener("pointerup",up,true)
      window.removeEventListener("pointercancel",cancel,true)
      window.removeEventListener("blur",cancel)
    }
  },[ref,kind,disabled])
  return kind ? <SurfaceLens className="mui-button-optics absolute inset-0 pointer-events-none" /> : null
}

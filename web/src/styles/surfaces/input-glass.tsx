import "../presets/input.css"
"use client"

import * as React from "react"
import { GlassLens } from "./liquid-glass"
import { createGlassPressMotion } from "./glass-press-motion"
import { registerGlass, glassGrowth } from "./glass-environment"
import "./input-glass.css"

/** The outer group owns the lens for addons and editable descendants. */
export const InputGlassGroup = React.createContext(false)

export function InputGlassField({ children, hidden = false }: { children: React.ReactElement; hidden?: boolean }) {
  const grouped = React.useContext(InputGlassGroup)
  if (grouped || hidden) return children
  return (
    <span data-input-glass-field="" className="relative isolate grid w-full min-w-0 rounded-md">
      <InputGlass />
      {children}
    </span>
  )
}

/** Mount inside the field surface. The native control keeps focus, layout and pointer ownership. */
export function InputGlass({ pointerScope, panel = false }: { pointerScope?: string; panel?: boolean }) {
  const layer = React.useRef<HTMLSpanElement>(null)
  const [geometry, setGeometry] = React.useState({ width: 0, height: 0, radius: 0 })
  const [visible, setVisible] = React.useState(false)

  React.useLayoutEffect(() => {
    const node = layer.current!
    const host = node.parentElement!
    const field = host.hasAttribute("data-input-glass-field")
      ? host.querySelector<HTMLElement>("input, textarea")! : host
    const events = pointerScope ? host.closest<HTMLElement>(pointerScope) ?? host : host
    function measure() {
      const width = field.offsetWidth
      const height = field.offsetHeight
      const style = getComputedStyle(field)
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, width / 2, height / 2)
      if (field !== host) {
        node.style.left = field.offsetLeft + width / 2 + "px"
        node.style.top = field.offsetTop + height / 2 + "px"
      }
      node.style.borderRadius = style.borderRadius
      node.style.width = width + "px"
      node.style.height = height + "px"
      node.style.setProperty("--input-grow-x", String(1 + Math.min(0.02, 4 / Math.max(1, width))))
      node.style.setProperty("--input-grow-y", String(1 + Math.min(0.02, 4 / Math.max(1, height))))
      setGeometry({ width, height, radius })
    }
    const resize = new ResizeObserver(measure)
    resize.observe(field)
    measure()
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(host)

    const unregister = panel ? undefined : registerGlass(host,"input")
    function disconnect() {
      unregister?.()
      observer.disconnect()
      resize.disconnect()
    }
    if (panel) return disconnect

    const motion = createGlassPressMotion(p => {
      node.style.setProperty("--input-press", String(p))
      glassGrowth(host,p)
    })
    let active: number | null = null
    function down(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0 || events.matches(":disabled, [data-disabled], :has(input:disabled,textarea:disabled)")) return
      if (events !== host) {
        const bounds = host.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return
      }
      active = event.pointerId
      motion.press()
    }
    function up(event: PointerEvent) {
      if (event.pointerId !== active) return
      active = null
      motion.release()
    }
    function cancel(event?: PointerEvent) {
      if (active === null || (event && event.pointerId !== active)) return
      active = null
      motion.cancel()
    }
    events.addEventListener("pointerdown", down, true)
    window.addEventListener("pointerup", up, true)
    window.addEventListener("pointercancel", cancel, true)
    const blur = () => cancel()
    window.addEventListener("blur", blur)
    return () => {
      disconnect()
      motion.dispose()
      events.removeEventListener("pointerdown", down, true)
      window.removeEventListener("pointerup", up, true)
      window.removeEventListener("pointercancel", cancel, true)
      window.removeEventListener("blur", blur)
    }
  }, [pointerScope, panel])

  const { width, height, radius } = geometry
  return (
    <span aria-hidden="true" ref={layer} data-panel={panel || undefined} className="mui-input-glass">
      {visible && width > 0 && height > 0 && (
        <GlassLens body="frosted" browserBackdrop shadow="none" className="h-full w-full"
          shapes={[{ cx: width / 2, cy: height / 2, hw: width / 2, hh: height / 2, radius }]}
          fallback={<span />} />
      )}
    </span>
  )
}

export const inputGlassHost = "relative isolate border border-transparent bg-transparent"

export const inputGlassPanelHost = "isolate border border-transparent bg-transparent text-popover-foreground shadow-md"

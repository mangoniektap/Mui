import { tokens as T } from "../tokens/system.ts"
import * as React from "react"

/** 只让展示内容过渡，保留宿主的焦点、命中区域和事件。 */
export function GlassContent({id,children}:{id:unknown; children:React.ReactNode}) {
  const [shown,setShown] = React.useState({id,children})
  const ref = React.useRef<HTMLSpanElement>(null)
  const latest = React.useRef({id,children})
  latest.current = {id,children}
  const previous = React.useRef(children)
  const entering = React.useRef(false)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) {
      if (id !== shown.id) setShown(latest.current)
      return
    }
    const clear = {opacity:1,filter:"blur(0px)"}
    const blurred = {opacity:0,filter:`blur(${T.motionContentBlur}px)`}
    if (id !== shown.id) {
      const exit = el.animate([clear,blurred],{duration:T.motionContentOut,easing:"ease-in",fill:"forwards"})
      exit.onfinish = () => {
        entering.current = true
        setShown(latest.current)
      }
      return () => { exit.onfinish = null; exit.cancel() }
    }
    if (entering.current) {
      entering.current = false
      const enter = el.animate([blurred,clear],{duration:T.motionContentIn,easing:"ease-out"})
      return () => enter.cancel()
    }
  },[id,shown.id])
  React.useLayoutEffect(() => {
    if (shown.id === id) previous.current = children
  })
  return <span data-glass-content-slot="" ref={ref} className="inline-flex items-center justify-center" style={{gap:"inherit"}}>
    {shown.id === id ? children : previous.current}
  </span>
}

/** 保留交互子节点。只处理同一位置的静态文字、SVG 与图标。 */
export function glassSlots(children:React.ReactNode): React.ReactNode {
  return React.Children.toArray(children).map((child,i) => {
    if (typeof child === "string" || typeof child === "number")
      return <GlassContent key={i} id={child}>{child}</GlassContent>
    if (!React.isValidElement<{children?: React.ReactNode; "aria-label"?:string}>(child)) return child
    if (child.type === React.Fragment) return <React.Fragment key={i}>{glassSlots(child.props.children)}</React.Fragment>
    if (typeof child.type === "string" && child.type !== "svg" && child.type !== "span") return child
    if (typeof child.type !== "string" && (child.props as { onClick?:unknown }).onClick) return child
    const label = child.props.children
    const identity = typeof label === "string" ? label : child.props["aria-label"] ?? (child.key?.includes("$") ? child.key : child.type)
    return <GlassContent key={i} id={identity}>{child}</GlassContent>
  })
}

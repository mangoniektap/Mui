import { tokens as T } from "../tokens/system.ts"
import * as React from "react"

/** 可在原宿主内整体切换一组内容，保留轨道和交互节点。 */
export function useGlassSwap<T>(ref: React.RefObject<HTMLElement | null>, id: T, contentsOnly = false) {
  const [shown, setShown] = React.useState<T>(() => id)
  const entering = React.useRef(false)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) {
      if (id !== shown) setShown(() => id)
      return
    }
    const clear = {opacity:1,filter:"blur(0px)"}
    const blurred = {opacity:0,filter:`blur(${T.motionContentBlur}px)`}
    const targets = contentsOnly ? Array.from(el.children) : [el]
    if (id !== shown) {
      const exits = targets.map(target => target.animate([clear,blurred],{duration:T.motionContentOut,easing:"ease-in",fill:"forwards"}))
      if (!exits.length) {
        setShown(() => id)
        return
      }
      exits[0].onfinish = () => {
        entering.current = true
        setShown(() => id)
      }
      return () => { exits[0].onfinish = null; exits.forEach(animation => animation.cancel()) }
    }
    if (entering.current) {
      entering.current = false
      const enters = targets.map(target => target.animate([blurred,clear],{duration:T.motionContentIn,easing:"ease-out"}))
      return () => enters.forEach(animation => animation.cancel())
    }
  },[id,shown,ref,contentsOnly])
  return shown
}

/** 只让展示内容过渡，保留宿主的焦点、命中区域和事件。 */
export function GlassContent({id,children}:{id:unknown; children:React.ReactNode}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const shown = useGlassSwap(ref,id)
  const previous = React.useRef(children)
  React.useLayoutEffect(() => {
    if (shown === id) previous.current = children
  })
  return <span data-glass-content-slot="" ref={ref} className="inline-flex items-center justify-center" style={{gap:"inherit"}}>
    {shown === id ? children : previous.current}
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

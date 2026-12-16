import { memo, useLayoutEffect, useRef, useState } from "react"
import "./surface-lens.css"
import { GlassLens } from "./liquid-glass"

/** 静态表面共用渲染器，仅为可见且已测量的轮廓生成位移图。 */
export const SurfaceLens = memo(function SurfaceLens({ className, shape = "capsule" }: { className: string; shape?: "capsule" | "square" | "panel" }) {
  const layer = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0, radius: 0 })
  const [visible, setVisible] = useState(false)
  useLayoutEffect(() => {
    const node = layer.current!
    const resize = new ResizeObserver(() => {
      const width = node.clientWidth, height = node.clientHeight
      const max = Math.min(width, height) / 2
      const radius = shape === "panel" ? Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0, max)
        : shape === "square" ? 0 : max
      setSize({ width, height, radius })
    })
    const viewport = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    resize.observe(node)
    viewport.observe(node)
    return () => {
      resize.disconnect()
      viewport.disconnect()
    }
  }, [shape])
  const hw = size.width / 2, hh = size.height / 2
  return (
    <span ref={layer} aria-hidden className={className}>
      {visible && hw > 0 && hh > 0 && (
        <GlassLens body="frosted" browserBackdrop shadow="none" className="h-full w-full"
          shapes={[{ cx: hw, cy: hh, hw, hh, radius: size.radius }]}
          fallback={<span />} />
      )}
    </span>
  )
})

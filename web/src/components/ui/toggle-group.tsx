import * as React from "react"
import { type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

import { toggleVariants } from "@/components/ui/toggle"
import { SegmentGlass, SegmentTrackGlass, segmentGlassMargin } from "@/styles/surfaces/segment-glass"
import { useSegmentGlassMotion } from "@/styles/surfaces/segment-glass-motion"
import type { GlassOutline } from "@/styles/surfaces/liquid-glass"
import { glassSlots, useGlassSwap } from "@/styles/surfaces/glass-content"
import { useGlassEnvironment } from "@/styles/surfaces/glass-environment"
import "./toggle-group.css"

/**
 * 单选组的一个栏目。
 * label 必给；给了 icon 就变成「图标在上、文字在下」的竖排形态。
 * 同一组里各栏 label 请保持**等长**（等长才等宽，玻璃滑块滑动时宽度不变、只滑位置）。
 */
export type ToggleGroupSegmentedItem = {
  value: string
  label: string
  icon?: React.ReactNode
}

/** 段：纯文字（高 32，底座高 = 它 + 2×Root 的 p-0.5） */
const SEG_TEXT = "h-8 px-4 text-sm"
/** 段：图标 + 文字（图标 16 + 间距 4 + 文字 14 + 上下 padding 16 = 50） */
const SEG_STACK = "min-w-[var(--segment-icon-width)] flex-col gap-1 px-4 py-2 text-[11px] leading-none"

/** 完整对齐时底层文字和图标继承激活色，局部覆盖时由透镜绘制颜色。 */
const SEG_BASE =
  "relative z-10 inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap outline-none text-muted-foreground hover:text-foreground data-[covered]:text-inherit data-[covered]:hover:text-inherit focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-[var(--state-disabled)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

/** 只有透镜与段实际对齐时，才给底层的整个段着色。 */
function updateSegmentCoverage(item: HTMLElement, segment: DOMRect, glass?: DOMRect) {
  const aligned = glass !== undefined &&
    Math.abs(segment.left - glass.left) < 1 &&
    Math.abs(segment.top - glass.top) < 1 &&
    Math.abs(segment.width - glass.width) < 1 &&
    Math.abs(segment.height - glass.height) < 1
  item.toggleAttribute("data-covered", aligned)
}

/** 浏览器折射已着色的 DOM 字形，两个网格层沿同一轮廓互补裁剪。 */
function SegmentInk({ icon, label }: Pick<ToggleGroupSegmentedItem, "icon" | "label">) {
  const className = cn("col-start-1 row-start-1 inline-flex items-center justify-center", icon && "flex-col gap-1")
  const content = <>{glassSlots(icon)}{glassSlots(label)}</>
  return (
    <span data-slot="toggle-group-ink" className="pointer-events-none inline-grid">
      <span data-ink="base" className={className}>{content}</span>
      <span data-ink="active" className={className} aria-hidden="true">{content}</span>
    </span>
  )
}

/** 用同一条圆角路径裁出主题色和普通色，坐标相对于字形网格。 */
function getInkClipPaths(outline: GlassOutline, rect: DOMRectReadOnly) {
  const px = (value: number) => Math.round(value * 100) / 100
  const left = outline.left - rect.left
  const top = outline.top - rect.top
  const right = outline.right - rect.left
  const bottom = outline.bottom - rect.top
  const radiusX = outline.radiusX
  const radiusY = outline.radiusY
  const corner = `A${px(radiusX)} ${px(radiusY)} 0 0 1`
  const shape = [
    `M${px(left + radiusX)} ${px(top)} H${px(right - radiusX)}`,
    `${corner} ${px(right)} ${px(top + radiusY)} V${px(bottom - radiusY)}`,
    `${corner} ${px(right - radiusX)} ${px(bottom)} H${px(left + radiusX)}`,
    `${corner} ${px(left)} ${px(bottom - radiusY)} V${px(top + radiusY)}`,
    `${corner} ${px(left + radiusX)} ${px(top)} Z`,
  ].join(" ")
  return {
    inside: `path("${shape}")`,
    outside: `path(evenodd, "M-4 -4 H${px(rect.width + 4)} V${px(rect.height + 4)} H-4 Z ${shape}")`,
  }
}

/** 一个段的盒子（相对 Root 的 padding box） */
type SegBox = {
  value: string | null
  x: number
  y: number
  w: number
  h: number
  on: boolean
}

const sameBoxes = (a: SegBox[], b: SegBox[]) =>
  a.length === b.length &&
  a.every(
    (s, i) =>
      s.value === b[i].value &&
      s.x === b[i].x &&
      s.y === b[i].y &&
      s.w === b[i].w &&
      s.h === b[i].h &&
      s.on === b[i].on
  )

/**
 * 图标 → 位图。canvas 画不了 React 节点，只能把 lucide 的 svg 序列化后当图片贴。
 * lucide 用 stroke="currentColor"，序列化前先换成真实色，否则在图片里等于黑色。
 * 按元素缓存，颜色变了才重建（选中/未选中两种）。
 */
const iconCache = new WeakMap<
  SVGElement,
  { color: string; img: HTMLImageElement }
>()

function iconImage(svg: SVGElement, color: string): HTMLImageElement | null {
  const hit = iconCache.get(svg)
  if (hit && hit.color === color) {
    return hit.img.complete && hit.img.naturalWidth > 0 ? hit.img : null
  }
  const markup = new XMLSerializer()
    .serializeToString(svg)
    .replaceAll("currentColor", color)
  const img = new Image()
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }))
  const releaseUrl = () => URL.revokeObjectURL(url)
  img.addEventListener("load", releaseUrl, { once: true })
  img.addEventListener("error", releaseUrl, { once: true })
  img.src = url
  iconCache.set(svg, { color, img })
  return null // 第一帧先返回空，等 onload 后由下一帧（live）补上
}

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    /** 单选组走胶囊底座 + 玻璃滑块的分段控件形态；多选组仍是原来那排按钮 */
    segmented?: boolean
  }
>({
  size: "default",
  variant: "default",
  spacing: 0,
  segmented: false,
})

const ROW_SIZE = 9

function useSegmentRows(
  root: React.RefObject<HTMLDivElement | null>, count: number, selected: number,
  disabled: boolean, dragging: React.RefObject<unknown>,
) {
  const last = Math.max(0, Math.ceil(count / ROW_SIZE) - 1)
  const selectedRow = Math.max(0, Math.floor(selected / ROW_SIZE))
  const [requested, request] = React.useState(selectedRow)
  React.useLayoutEffect(() => { request(selectedRow) }, [selectedRow, selected])
  React.useLayoutEffect(() => { request(row => Math.min(row, last)) }, [last])
  const row = Math.min(last, useGlassSwap(root, requested, true))
  const restoreFocus = React.useRef(false)
  const turn = React.useCallback((direction: number, keyboard = false) => {
    if (disabled || dragging.current || requested !== row) return
    const next = row + direction
    if (next < 0 || next > last) return
    restoreFocus.current = keyboard || !!root.current?.contains(document.activeElement)
    request(next)
  }, [disabled, dragging, requested, row, last, root])

  React.useLayoutEffect(() => {
    if (!restoreFocus.current) return
    restoreFocus.current = false
    root.current?.querySelector<HTMLElement>('[data-slot="toggle-group-item"]:not(:disabled)')?.focus({preventScroll:true})
  }, [row, root])

  const latestTurn = React.useRef(turn)
  React.useLayoutEffect(() => { latestTurn.current = turn }, [turn])
  React.useEffect(() => {
    const el = root.current
    if (!el || !last || disabled) return
    let distance = 0, previous = 0, locked = false
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.defaultPrevented || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      event.preventDefault()
      const now = performance.now()
      if (now - previous > 140 || event.deltaY * distance < 0) {
        distance = 0
        locked = false
      }
      previous = now
      if (locked) return
      distance += event.deltaY * (event.deltaMode === 0 ? 1 : 40)
      if (Math.abs(distance) >= 24) {
        locked = true
        latestTurn.current(Math.sign(distance))
      }
    }
    el.addEventListener("wheel", wheel, {passive:false})
    return () => el.removeEventListener("wheel", wheel)
  }, [root, last, disabled])
  return { row, turn, paged: last > 0, changing: requested !== row }
}

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  items,
  activeColor,
  useBrowserBackdropOnly = !!items,
  stabilizeBackdrop = false,
  style,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    /** 栏目清单（个数 = 长度）：只为单选组准备，给了就不用再写 ToggleGroupItem */
    items?: ToggleGroupSegmentedItem[]
    /** 玻璃覆盖处的文字和图标颜色，默认使用主题主色。 */
    activeColor?: string
    /** 半透明底座使用浏览器合成画面取样，避免重复绘制底座和文字。 */
    useBrowserBackdropOnly?: boolean
    /** 浏览器取样模式下，惯性只改变玻璃外形，折射沿基准轮廓平移。 */
    stabilizeBackdrop?: boolean
  }) {
  /** 只有 type="single" 换成胶囊底座：底座白色 classical，选中区域是玻璃 */
  const segmented = props.type === "single"
  const stableGlass = useBrowserBackdropOnly && stabilizeBackdrop
  const rootRef = React.useRef<HTMLDivElement>(null)
  useGlassEnvironment(rootRef,segmented ? "segment" : undefined)
  /** 玻璃块（= 段盒子）本身，画布比它四周各外扩 lensMargin */
  const glassRef = React.useRef<HTMLSpanElement>(null)
  /** 外扩量：paintInk 里要用，但它随段高变，用 ref 传进去 */
  const marginRef = React.useRef(0)
  /** 每个段的盒子（相对 Root 的 padding box）：玻璃按它摆位、也按它吸附 */
  const [segs, setSegs] = React.useState<SegBox[]>([])
  const drag = React.useRef<{ id: number; x0: number; y0: number; baseX: number; w: number; moved: boolean } | null>(null)
  /** 按下预览的段号，不改变已提交值。 */
  const [pending, setPending] = React.useState<number | null>(null)
  /** 拖动结束浏览器会补发一次 click，先拦下来（提交那一发自己放行） */
  const swallow = React.useRef(false)
  const count = items ? items.length : React.Children.count(children)
  const paginated = segmented && count > ROW_SIZE
  const nodes = paginated && !items ? React.Children.toArray(children) : undefined
  const selectedValue = props.type === "single" ? props.value ?? props.defaultValue : undefined
  const selectedIndex = !paginated ? -1 : items
    ? items.findIndex(item => item.value === selectedValue)
    : nodes!.findIndex(child => React.isValidElement<{value:string}>(child) && child.props.value === selectedValue)
  const { row, turn, paged, changing } = useSegmentRows(rootRef, segmented ? count : 0, selectedIndex, !!props.disabled, drag)
  const start = row * ROW_SIZE
  const visibleItems = paged ? items?.slice(start, start + ROW_SIZE) : items

  React.useLayoutEffect(() => {
    if (!segmented) {
      setSegs([])
      return
    }
    const root = rootRef.current
    if (!root) return
    // 段的位置全量量一遍：玻璃要滑到哪一段、松手吸附到哪一段，都从这份盒子算。
    // 非受控组的选中态读取 Radix 写入的 data-state。
    const read = () => {
      const els = Array.from(
        root.querySelectorAll<HTMLElement>('[data-slot="toggle-group-item"]')
      )
      const next = els.map((el) => ({
        value: el.getAttribute("data-value"),
        x: el.offsetLeft,
        y: el.offsetTop,
        w: el.offsetWidth,
        h: el.offsetHeight,
        on: el.getAttribute("data-state") === "on",
      }))
      setSegs((prev) => (sameBoxes(prev, next) ? prev : next))
    }
    read()
    const mo = new MutationObserver(read)
    mo.observe(root, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-state", "data-value"],
    })
    // 栏宽随文字 / 字号 / 栏数变 → 位置要重量
    const ro = new ResizeObserver(read)
    ro.observe(root)
    return () => {
      mo.disconnect()
      ro.disconnect()
    }
  }, [segmented, count, row])

  const value = props.type === "single" ? props.value : undefined
  // 受控组直接使用已提交的值，松手时不等 MutationObserver 才离开旧段。
  const active = segs.findIndex((segment) => value === undefined ? segment.on : segment.value === value)
  const trackMin = segs[0]?.x ?? 0
  const trackMax = segs[segs.length - 1]?.x ?? trackMin
  const clampX = (x: number) => Math.min(Math.max(x, trackMin), trackMax)
  const box = segs[pending ?? active]
  const glassLeft = box?.x ?? 0
  const refreshCoverage = React.useCallback(() => {
    const glass = glassRef.current?.getBoundingClientRect()
    for (const item of rootRef.current?.querySelectorAll<HTMLElement>('[data-slot="toggle-group-item"]') ?? []) {
      updateSegmentCoverage(item, item.getBoundingClientRect(), glass)
    }
  }, [])
  React.useLayoutEffect(refreshCoverage, [refreshCoverage, segmented, box, glassLeft])

  const setInkOutline = React.useCallback((outline: GlassOutline | null) => {
    const root = rootRef.current
    if (!root) return
    if (!outline) {
      root.removeAttribute("data-direct-ink")
      root.removeAttribute("data-glass-ink-outline")
      return
    }
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-slot="toggle-group-ink"]'), (element) => ({
      element,
      rect: element.getBoundingClientRect(),
    }))
    for (const { element, rect } of items) {
      const intersects = outline.left < rect.right && outline.right > rect.left &&
        outline.top < rect.bottom && outline.bottom > rect.top
      if (intersects) {
        const { inside, outside } = getInkClipPaths(outline, rect)
        element.style.setProperty("--seg-ink-inside", inside)
        element.style.setProperty("--seg-ink-outside", outside)
      }
      element.toggleAttribute("data-ink-clipped", intersects)
    }
    root.toggleAttribute("data-direct-ink", !!outline.directInk)
    root.toggleAttribute("data-glass-ink-outline", true)
  }, [])
  const liveLens = useBrowserBackdropOnly && !stableGlass && !!items
  const lensMargin = segmentGlassMargin(box?.h ?? 0, liveLens ? box?.w : 0)
  marginRef.current = lensMargin

  /**
   * 内容层：字 / 图标单独画进 uInk，走 q = vv - n*shift ——
   * 只被凸透镜折射，不参与 backdrop 那层的凹透镜压缩，所以尺寸不变。
   */
  const paintInk = React.useCallback(
    (
      ctx: CanvasRenderingContext2D,
      _w: number,
      _h: number,
      dpr: number
    ) => {
      const root = rootRef.current
      const glass = glassRef.current
      if (!root || !glass) return false
      let ready = true
      const direct = liveLens
      const g = direct ? { left: 0, top: 0 } : glass.getBoundingClientRect()
      const m = direct ? 0 : marginRef.current
      ctx.save()
      ctx.scale(dpr, dpr)
      const tint = getComputedStyle(root).color
      for (const el of root.querySelectorAll<HTMLElement>(
        '[data-slot="toggle-group-item"]'
      )) {
        const er = el.getBoundingClientRect()
        if (g instanceof DOMRect) updateSegmentCoverage(el, er, g)
        const cx = er.left - g.left + m + er.width / 2
        const cy = er.top - g.top + m + er.height / 2
        const svg = el.querySelector<SVGElement>(direct ? '[data-ink="active"] svg' : 'svg')
        if (direct && !svg && el.querySelector('[data-ink="active"] > :nth-child(2)')) ready = false
        if (svg) {
          const img = iconImage(svg, tint)
          if (!img) ready = false
          if (img) {
            const sr = svg.getBoundingClientRect()
            ctx.drawImage(
              img,
              sr.left - g.left + m,
              sr.top - g.top + m,
              sr.width,
              sr.height
            )
          }
        }
        const label = direct
          ? el.querySelector<HTMLElement>('[data-ink="active"] > :last-child')
          : el.lastElementChild as HTMLElement | null
        const text = label?.textContent?.trim() || el.textContent?.trim()
        if (!text) continue
        const lr = label?.getBoundingClientRect()
        const ls = getComputedStyle(label ?? el)
        ctx.save()
        ctx.translate(lr && lr.width ? lr.left - g.left + m + lr.width / 2 : cx,
          lr && lr.height ? lr.top - g.top + m + lr.height / 2 : cy)
        ctx.font = `${ls.fontStyle} ${ls.fontWeight} ${ls.fontSize} ${ls.fontFamily}`
        ctx.fillStyle = tint
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(text, 0, 0)
        ctx.restore()
      }
      ctx.restore()
      return ready
    },
    [liveLens]
  )

  const glassMotion = useSegmentGlassMotion({
    rootRef, glassRef, trackMin, trackMax, liveLens, refreshCoverage,
  })

  // 捕获目标失效、切出应用或渲染上下文中断时，浏览器不一定再向按钮派发 pointerup。
  const interrupt = React.useEffectEvent((event: Event) => {
    const d = drag.current
    if (!d) return
    if (event instanceof PointerEvent) {
      if (event.pointerId !== d.id) return
      // 正常松手由组内的 handlePointerUp 提交。
      if (event.type === "pointerup" && rootRef.current && event.composedPath().includes(rootRef.current)) return
    }
    if (event.type === "visibilitychange" && !document.hidden) return
    cancelDrag()
  })
  React.useEffect(() => {
    const root = rootRef.current
    if (!segmented || !root) return
    const controller = new AbortController()
    const options = { signal: controller.signal }
    window.addEventListener("blur", interrupt, options)
    window.addEventListener("pointerup", interrupt, { ...options, capture: true })
    window.addEventListener("pointercancel", interrupt, { ...options, capture: true })
    document.addEventListener("visibilitychange", interrupt, options)
    root.addEventListener("webglcontextlost", interrupt, { ...options, capture: true })
    return () => controller.abort()
  }, [segmented])

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (changing || !segmented || drag.current || !segs.length || e.button !== 0 || !e.isPrimary) return
    const el =
      e.target instanceof Element
        ? e.target.closest<HTMLButtonElement>('[data-slot="toggle-group-item"]')
        : null
    if (!el || el.disabled) return
    // 捕获在原按钮上，导航栏随页面换位置时也能收到松手事件和正确的 click。
    el.setPointerCapture(e.pointerId)
    swallow.current = false
    glassMotion.press(el.getAttribute("data-state") !== "on", el.offsetLeft)
    // 仅预览，松手由原生点击或拖动提交一次。
    const index = segs.findIndex(s => s.x === el.offsetLeft)
    if (index >= 0) setPending(index)
    // 以按下的段为基准计算目标位置。
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, baseX: el.offsetLeft, w: el.offsetWidth, moved: false }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!(e.buttons & 1)) return cancelDrag()
    const dx = e.clientX - d.x0
    const dy = e.clientY - d.y0
    if (Math.abs(dx) > 3) d.moved = true
    glassMotion.follow(d.baseX, dx, dy, d.moved)
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setPending(null)
    if (!d?.moved) {
      glassMotion.release(d.baseX)
      return
    }
    swallow.current = true
    // 用指针落点决定选中项，玻璃的视觉滞后不改变选择。
    const center = clampX(d.baseX + e.clientX - d.x0) + d.w / 2
    let to = 0
    let best = Infinity
    segs.forEach((s, i) => {
      const dist = Math.abs(s.x + s.w / 2 - center)
      if (dist < best) {
        best = dist
        to = i
      }
    })
    glassMotion.release(segs[to]?.x ?? d.baseX)
    if (segs[to]?.on) return
    const el = rootRef.current?.querySelectorAll<HTMLElement>(
      '[data-slot="toggle-group-item"]'
    )[to]
    if (!el) return
    swallow.current = false // 这一发是提交，放行
    el.click()
    swallow.current = true // 后续浏览器补发的 click 继续拦
  }

  function cancelPointer(e: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return
    cancelDrag()
  }

  function cancelDrag() {
    swallow.current = true
    drag.current = null
    setPending(null)
    glassMotion.cancel(segs[active]?.x)
  }

  function handleClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (changing) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    // 拖动结束后浏览器补发的那一次 click：拦掉，不参与选中
    if (swallow.current && e.detail !== 0) {
      swallow.current = false
      e.stopPropagation()
      e.preventDefault()
      return
    }
    // 单选组不允许"取消选中"：点已经选中的那一栏什么都不做。
    // 否则 Radix 会把值清成空串，玻璃失去锚点直接消失。
    const el =
      e.target instanceof Element
        ? e.target.closest('[data-slot="toggle-group-item"]')
        : null
    if (el?.getAttribute("data-state") === "on") {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  return (
    <ToggleGroupPrimitive.Root
      ref={rootRef}
      data-slot="toggle-group"
      data-row={paged ? row : undefined}
      data-stacked={paged && items?.some(item => item.icon) ? "" : undefined}
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={
        {
          "--gap": spacing,
          ...style,
          ...(paged && { "--segment-columns": ROW_SIZE }),
          ...(segmented && {
            "--seg-active-color": activeColor?.trim() || "var(--primary)",
            color: "var(--seg-active-color, var(--primary, var(--foreground)))",
          }),
        } as React.CSSProperties
      }
      className={cn(
        segmented
          ? "relative inline-flex w-fit touch-none items-center rounded-full border border-input bg-card p-0.5 shadow-sm select-none"
          : "group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-md data-[spacing=default]:data-[variant=outline]:shadow-xs",
        segmented && "segment-glass-track",
        className
      )}
      {...props}
      onKeyDownCapture={event => {
        props.onKeyDownCapture?.(event)
        if (!paged || event.defaultPrevented || !["PageUp", "PageDown"].includes(event.key)) return
        event.preventDefault()
        event.stopPropagation()
        turn(event.key === "PageDown" ? 1 : -1, true)
      }}
      onPointerDown={segmented ? handlePointerDown : undefined}
      onPointerMove={segmented ? handlePointerMove : undefined}
      onPointerUp={segmented ? handlePointerUp : undefined}
      onPointerCancel={segmented ? cancelPointer : undefined}
      onLostPointerCapture={segmented ? cancelPointer : undefined}
      onClickCapture={segmented ? handleClickCapture : undefined}
    >
      {segmented && <SegmentTrackGlass />}
      <ToggleGroupContext.Provider value={{ variant, size, spacing, segmented }}>
        {segmented && visibleItems
          ? visibleItems.map((item) => (
              <ToggleGroupPrimitive.Item
                key={item.value}
                data-slot="toggle-group-item"
                data-value={item.value}
                value={item.value}
                className={cn(SEG_BASE, item.icon ? SEG_STACK : SEG_TEXT)}
              >
                {useBrowserBackdropOnly ? <SegmentInk icon={item.icon} label={item.label} /> : (
                  <>
                    {glassSlots(item.icon)}
                    {glassSlots(item.label)}
                  </>
                )}
              </ToggleGroupPrimitive.Item>
            ))
          : nodes ? nodes.slice(start, start + ROW_SIZE) : children}
      </ToggleGroupContext.Provider>
      {segmented && box && (
        <SegmentGlass
          box={box}
          glassLeft={glassLeft}
          glassRef={glassRef}
          rootRef={rootRef}
          refreshCoverage={refreshCoverage}
          stableGlass={stableGlass}
          liveLens={liveLens}
          useBrowserBackdropOnly={useBrowserBackdropOnly}
          onOutlineChange={items ? setInkOutline : undefined}
          paintInk={paintInk}
          progress={glassMotion.progress}
        />
      )}
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-value={props.value}
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        context.segmented
          ? cn(SEG_BASE, SEG_TEXT)
          : cn(
              toggleVariants({
                variant: context.variant || variant,
                size: context.size || size,
              }),
              "w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10",
              "data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l"
            ),
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

export { ToggleGroup, ToggleGroupItem }

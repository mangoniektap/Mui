import { useLayoutEffect, type RefObject } from "react"
import { adaptGlass, type GlassKind } from "./glass-color"
import { contourCut, glassBridge } from "./glass-tension"
import "./glass-environment.css"

type Member = { placement?: string; kind: GlassKind; visible: boolean; grow: number; colorDirty: boolean }
const members = new Map<HTMLElement,Member>()
let frame = 0
let motionFrame = 0
let mediaTimer = 0
// CSS 位置动画和外部变换也影响间距。仅在实际运动期间跟踪。
function trackMotion(event: Event) {
  if (!(event.target instanceof Element) || !members.has(event.target as HTMLElement) || motionFrame) return
  function tick() {
    motionFrame = 0
    for (const [host,state] of members) {
      if (!state.visible) continue
      state.colorDirty = true
      if (!motionFrame && host.getAnimations().some(a => a.playState === "running"))
        motionFrame = requestAnimationFrame(tick)
    }
    schedule()
  }
  tick()
}
let resize: ResizeObserver, visible: IntersectionObserver, changes: MutationObserver

function connect(a: DOMRect,b: DOMRect,vertical: boolean) {
  const gap = vertical ? b.top-a.bottom : b.left-a.right
  const offset = vertical ? (a.left+a.right-b.left-b.right)/2 : (b.top+b.bottom-a.top-a.bottom)/2
  const flat = (r: DOMRect) => Math.max(0,vertical ? r.width-r.height : r.height-r.width)/2
  return glassBridge(gap,Math.min(a.width,a.height),Math.min(b.width,b.height),offset,flat(a),flat(b))
}

type Face = { host: HTMLElement; box: DOMRect; raw: DOMRect; cuts: string[] }
function cut(face: Face, vertical: boolean, start: boolean, shape: NonNullable<ReturnType<typeof glassBridge>>) {
  const {raw,box} = face
  const sx = raw.width / box.width, sy = raw.height / box.height
  const along = vertical ? sy : sx, across = vertical ? sx : sy
  face.cuts.push(contourCut(raw.width, raw.height, vertical, start,
    shape, along, across))
}
function resetContour(host: HTMLElement) {
  host.removeAttribute("data-glass-joined")
  host.style.removeProperty("--mui-glass-contour")
}
function paint(parent?: Element) {
  const rows = new Map<Element,Face[]>()
  for (const [host, state] of members) {
    if (!state.visible || !host.parentElement || (parent && host.parentElement !== parent)) continue
    const raw = host.getBoundingClientRect()
    if (!raw.width || !raw.height) { resetContour(host); continue }
    if (state.colorDirty) {
      const dynamic = adaptGlass(host, state.kind, raw)
      if (dynamic && !mediaTimer) mediaTimer = window.setTimeout(() => { mediaTimer = 0; refresh() },150)
      state.colorDirty = false
    }
    if (host.closest('[data-slot="button-group"]') || host.matches(":disabled,[data-disabled],:has(input:disabled,textarea:disabled)")) {
      resetContour(host)
      continue
    }
    const dx = state.kind === "input" ? Math.min(2,raw.width*.01)*state.grow : raw.width*state.grow/2
    const dy = state.kind === "input" ? Math.min(2,raw.height*.01)*state.grow : raw.height*state.grow/2
    const box = new DOMRect(raw.left-dx,raw.top-dy,raw.width+2*dx,raw.height+2*dy)
    const group = rows.get(host.parentElement) ?? []
    group.push({host,box,raw,cuts:[]})
    rows.set(host.parentElement,group)
  }
  for (const group of rows.values()) {
    for (const first of group) {
      const {host,box:a,raw} = first
      let linked = false
      for (const second of group) {
        const {host:other,box:b} = second
        if (host === other) continue
        const vertical = b.top > a.top && Math.abs(b.left+b.right-a.left-a.right) < Math.min(a.width,b.width)*.5
        if (!vertical && b.left <= a.left) continue
        const shape = connect(a,b,vertical)
        if (!shape) continue
        const {width,height,path,depth:d,alpha,outline} = shape
        cut(first,vertical,true,shape)
        cut(second,vertical,false,shape)
        const x = vertical ? a.width/2+shape.y : a.width-d
        const y = vertical ? a.height-d : a.height/2-shape.y
        host.style.setProperty("--neck-x", (x+a.x-raw.x-host.clientLeft)+"px")
        host.style.setProperty("--neck-y", (y+a.y-raw.y-host.clientTop)+"px")
        host.style.setProperty("--neck-rotate",vertical ? "90deg" : "0deg")
        host.style.setProperty("--neck-width",width+"px")
        host.style.setProperty("--neck-height",height+"px")
        host.style.setProperty("--neck-path",'path("'+path+'")')
        host.style.setProperty("--neck-alpha",String(alpha))
        const rim = '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="0 0 '+width+' '+height+'"><path fill="none" stroke="rgb(135,135,135)" stroke-opacity=".48" stroke-width="1.4" d="'+outline+'"/></svg>'
        host.style.setProperty("--neck-rim",'url("data:image/svg+xml,'+encodeURIComponent(rim)+'")')
        host.style.setProperty("--neck-end",other.style.getPropertyValue("--mui-glass-tint"))
        host.style.setProperty("--neck-end-alpha",other.style.getPropertyValue("--mui-glass-alpha"))
        for (const [key, element] of [["start",host],["end",other]] as const) {
          const lift = Number(element.style.getPropertyValue("--mui-glass-lift"))
          const press = Number(element.style.getPropertyValue("--button-press"))
          const surface = members.get(element)
          const dark = element.hasAttribute("data-glass-dark")
          const light = surface?.kind === "input"
            ? (dark ? .01 : .025) + (element.matches(":focus-within,[data-state=open]") ? (dark ? .015 : .055) : 0) + (dark ? .035 : .12)*surface.grow
            : lift*press
          host.style.setProperty("--neck-"+key+"-lift", (100*light)+"%")
        }
        linked = true
        break
      }
      host.toggleAttribute("data-glass-joined",linked)
    }
    for (const {host,raw,cuts} of group) {
      if (!cuts.length) host.style.removeProperty("--mui-glass-contour")
      else {
        const outer = `M-24 -24H${raw.width+24}V${raw.height+24}H-24Z`
        host.style.setProperty("--mui-glass-contour", `path(evenodd,"${outer}${cuts.join("")}")`)
      }
    }
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(() => {
    frame = 0
    paint()
  })
}
function refresh() {
  for (const m of members.values()) m.colorDirty = true
  schedule()
}
// 滚动只改变背景采样位置，合并连续事件，末帧保留最终位置。
let scrollTimer = 0
function onScroll() {
  if (scrollTimer) return
  scrollTimer = window.setTimeout(() => {
    scrollTimer = 0
    refresh()
  }, 64)
}
function start() {
  resize = new ResizeObserver(refresh)
  visible = new IntersectionObserver(entries => {
    for (const e of entries) {
      const state = members.get(e.target as HTMLElement)
      if (state) {
        state.visible = e.isIntersecting
        state.colorDirty = true
        if (!state.visible) resetContour(e.target as HTMLElement)
      }
    }
    schedule()
  })
  changes = new MutationObserver(events => {
    for (const event of events) {
      const target = event.target
      if (!(target instanceof HTMLElement)) continue
      if (!target.closest("[data-mui-glass]")) { refresh(); break }
      const m = members.get(target)
      if (!m) continue
      if (event.attributeName !== "style") { m.colorDirty = true; schedule(); continue }
      // 外部定位更新也要重算间隙。忽略引擎自己写回的颜色、按压与连接参数。
      const s = target.style
      const placement = [s.transform,s.translate,s.scale,s.left,s.top,s.right,s.bottom,s.margin].join("|")
      if (placement !== m.placement) { m.placement = placement; m.colorDirty = true; schedule() }
    }
  })
  changes.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:["class","style","data-theme","disabled"]})
  window.addEventListener("mui-glass-background",refresh)
  window.addEventListener("transitionrun",trackMotion,true)
  window.addEventListener("animationstart",trackMotion,true)
  window.addEventListener("scroll",onScroll,true)
  window.addEventListener("resize",refresh)
  window.addEventListener("load",refresh,true)
}
export function registerGlass(host: HTMLElement, kind: GlassKind) {
  if (!members.size) start()
  members.set(host,{kind, visible:false,grow:0,colorDirty:true})
  host.dataset.muiGlass = kind
  visible.observe(host)
  resize.observe(host)
  return () => {
    members.delete(host)
    visible.unobserve(host)
    resize.unobserve(host)
    host.removeAttribute("data-mui-glass")
    resetContour(host)
    host.removeAttribute("data-glass-dark")
    if (members.size) schedule()
    else {
      resize.disconnect()
      visible.disconnect()
      changes.disconnect()
      cancelAnimationFrame(motionFrame)
      motionFrame = 0
      clearTimeout(scrollTimer)
      scrollTimer = 0
      clearTimeout(mediaTimer)
      mediaTimer = 0
      window.removeEventListener("mui-glass-background",refresh)
      window.removeEventListener("transitionrun",trackMotion,true)
      window.removeEventListener("animationstart",trackMotion,true)
      window.removeEventListener("scroll",onScroll,true)
      window.removeEventListener("resize",refresh)
      window.removeEventListener("load",refresh,true)
      cancelAnimationFrame(frame)
      frame = 0
    }
  }
}
export function glassGrowth(host: HTMLElement | null, grow: number) {
  if (!host) return
  const m = members.get(host)
  if (!m || m.grow === grow) return
  m.grow = grow
  // 按压回调已经在动画帧内，当前组的接缝必须与本帧轮廓同步。
  if (m.visible && host.parentElement) paint(host.parentElement)
}
export function useGlassEnvironment(ref: RefObject<HTMLElement|null>,kind?: GlassKind) {
  useLayoutEffect(() => {
    if (ref.current && kind) return registerGlass(ref.current,kind)
  },[ref,kind])
}

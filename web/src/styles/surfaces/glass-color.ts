import { buttonPreset, inputPreset, segmentPreset } from "../presets/values.ts"
import { tokens as T } from "../tokens/system.ts"
/** 局部配色。采样和颜色计算只在背景、位置或尺寸变化时进行。 */
type RGB = [number, number, number]
const black: RGB = [0, 0, 0], white: RGB = [255, 255, 255]
let probe: CanvasRenderingContext2D | null
function canvas() {
  if (!probe) {
    const element = document.createElement("canvas")
    element.width = element.height = 1
    probe = element.getContext("2d", { willReadFrequently: true })
  }
  return probe
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGB
}

export function luminance(rgb: RGB) {
  const [r,g,b] = rgb.map(value => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126*r + 0.7152*g + 0.0722*b
}

/** 优先保留原色，仅在对比不足时向黑/白移动。 */
export function legible(ink: RGB, bg: RGB, ratio: number = T.stateContrast) {
  const y = luminance(bg)
  const end = y > 0.179 ? black : white
  for (let i = 0; i <= 32; i++) {
    const candidate = mix(ink, end, i / 32)
    const other = luminance(candidate)
    if ((Math.max(y, other) + .05) / (Math.min(y, other) + .05) >= ratio) return candidate
  }
  return end
}

const css = (c: RGB) => "rgb(" + c.join(" ") + ")"
const parsedColors = new Map<string, RGB>()
function parse(value: string, base: RGB): RGB {
  if (!value.trim() || value === "rgba(0, 0, 0, 0)") return base
  const key = value + "|" + base.join(",")
  const cached = parsedColors.get(key)
  if (cached) return cached
  const ctx = canvas()
  if (!ctx) return base
  ctx.fillStyle = css(base)
  ctx.fillRect(0,0,1,1)
  ctx.fillStyle = value
  ctx.fillRect(0,0,1,1)
  const [r,g,b] = ctx.getImageData(0,0,1,1).data
  const color: RGB = [r,g,b]
  if (parsedColors.size >= 256) parsedColors.delete(parsedColors.keys().next().value!)
  parsedColors.set(key, color)
  return color
}

// 隔离跨域图片，避免污染用于解析颜色的画布。
function pixel(el: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement, x: number, y: number, base: RGB, rect = el.getBoundingClientRect(), fit = getComputedStyle(el).objectFit) {
  const width = el instanceof HTMLImageElement ? el.naturalWidth : el instanceof HTMLVideoElement ? el.videoWidth : el.width
  const height = el instanceof HTMLImageElement ? el.naturalHeight : el instanceof HTMLVideoElement ? el.videoHeight : el.height
  if (!width || !height || !rect.width || !rect.height) return base
  const ctx = document.createElement("canvas").getContext("2d", {willReadFrequently:true})
  if (!ctx) return base
  try {
    ctx.fillStyle = css(base)
    ctx.fillRect(0,0,1,1)
    const ratio = fit === "cover" ? Math.max(rect.width/width,rect.height/height) :
      fit === "contain" ? Math.min(rect.width/width,rect.height/height) : 0
    const w = ratio ? width*ratio : rect.width, h = ratio ? height*ratio : rect.height
    const sx = (x-rect.left+(w-rect.width)/2)*width/w
    const sy = (y-rect.top+(h-rect.height)/2)*height/h
    ctx.drawImage(el,sx,sy,1,1,0,0,1,1)
    const [r,g,b] = ctx.getImageData(0,0,1,1).data
    return [r,g,b] as RGB
  } catch { return base }
}

const images = new Map<string,HTMLImageElement>()
function background(host: HTMLElement, x: number, y: number, base: RGB) {
  const stack = document.elementsFromPoint(x,y)
  const pos = stack.indexOf(host)
  // 模态弹层会让触发器及祖先都退出命中测试，沿原层级还原局部底色。
  const behind = pos < 0 ? [] : stack.slice(pos + 1)
  if (pos < 0) {
    for (let parent = host.parentElement; parent; parent = parent.parentElement) behind.push(parent)
  }
  const layers = behind.filter(el => !host.contains(el) && !el.closest("[data-mui-glass]"))
  let color = base
  let dynamic = false
  for (const el of layers.reverse()) {
    if (el instanceof HTMLCanvasElement || (el instanceof HTMLVideoElement && !el.paused)) dynamic = true
    const style = getComputedStyle(el)
    color = parse(style.backgroundColor, color)
    const gradient = style.backgroundImage
    if (gradient.startsWith("linear-gradient(")) {
      const colors = gradient.match(/(?:rgba?|oklch|color)\([^()]+\)/g)
      if (colors && colors.length >= 2) {
        const r = el.getBoundingClientRect()
        const angle = Number(gradient.match(/\(([-.\d]+)deg/)?.[1] ?? 180)*Math.PI/180
        const dx = Math.sin(angle), dy = -Math.cos(angle)
        const t = .5 + ((x-r.left-r.width/2)*dx+(y-r.top-r.height/2)*dy) / Math.max(1,Math.abs(dx)*r.width+Math.abs(dy)*r.height)
        const p = Math.max(0, Math.min(1,t))*(colors.length-1)
        const i = Math.min(colors.length-2, Math.floor(p))
        color = mix(parse(colors[i],color),parse(colors[i+1],color),p-i)
      }
    }
    // 只复用同源、可读取的图片。跨域或还未解码时沿用底色。
    const src = gradient.match(/^url\("(.+)"\)$/)?.[1]
    if (src && src.startsWith(location.origin+"/")) {
      let image = images.get(src)
      if (!image) {
        image = new Image()
        image.onload = () => window.dispatchEvent(new Event("mui-glass-background"))
        image.src = src
        if (images.size >= 24) images.delete(images.keys().next().value!)
        images.set(src,image)
      }
      if (image.naturalWidth) color = pixel(image,x,y,color,el.getBoundingClientRect(),style.backgroundSize)
    }
    if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement || el instanceof HTMLVideoElement)
      color = pixel(el,x,y,color)
  }
  return {color,dynamic}
}

export type GlassKind = "input" | "segment" | "switch" | "default" | "destructive" | "secondary" | "outline"
export function adaptGlass(host: HTMLElement, kind: GlassKind, rect: DOMRect) {
  const style = getComputedStyle(host)
  const token = (name: string, fallback: RGB) => parse(style.getPropertyValue("--"+name),fallback)
  const {color:bg,dynamic} = background(host, rect.left + rect.width/2, rect.top + rect.height/2, token("background",white))
  const dark = luminance(bg) < T.stateDarkThreshold
  const paper = token("popover",token("background",white))
  const foreground = token("foreground",black)
  // 局部背景与页面明暗相反时，从同一主题中交换中性色的明暗角色。
  const invert = (luminance(paper) < T.stateDarkThreshold) !== dark
  const neutral = invert ? foreground : paper
  const ink = invert ? paper : foreground
  const accent = token("primary",ink)
  const tint = kind === "destructive" ? token("destructive",ink) : kind === "default" ? accent :
    kind === "secondary" ? token("secondary",neutral) : neutral
  const opacity = kind === "default" || kind === "destructive" ? buttonPreset.buttonAlpha : kind === "secondary" ? buttonPreset.buttonSecondaryAlpha :
    kind === "outline" ? buttonPreset.buttonOutlineAlpha : kind === "segment" ? segmentPreset.segmentAlpha : inputPreset.inputAlpha
  const surface = mix(bg,tint,opacity)
  const preferred = kind === "destructive" ? token("destructive-foreground",white) :
    kind === "default" ? token("primary-foreground",white) :
    kind === "secondary" ? token("secondary-foreground",ink) : ink
  const set = (key: string, value: string) => {
    const prop = "--mui-"+key
    if (host.style.getPropertyValue(prop) !== value) host.style.setProperty(prop, value)
  }
  host.toggleAttribute("data-glass-dark", dark)
  set("glass-tint", css(tint))
  set("glass-alpha", String(opacity))
  set("glass-lift", kind === "outline" ? (dark ? ".075" : ".07") : "0")
  set("glass-ink", css(legible(preferred,surface)))
  set("glass-subtle", css(legible(token("muted-foreground",ink),surface)))
  set("glass-accent",css(accent))
  if (kind === "switch") set("glass-thumb", css(dark ? ink : neutral))
  set("glass-off",css(invert ? mix(bg,ink,.31) : token("input",bg)))
  return dynamic
}

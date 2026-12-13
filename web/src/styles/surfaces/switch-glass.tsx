import "../presets/switch.css"
import { switchPreset } from "../presets/values.ts"
import * as React from "react"
import { GlassLens } from "./liquid-glass"
import { createGlassPressMotion } from "./glass-press-motion"
import { useGlassEnvironment } from "./glass-environment"

export const switchInset = switchPreset.switchInset
export function useSwitchGlass(host:React.RefObject<HTMLElement|null>,pressed:boolean,position:number,travel:number,dragging:boolean) {
  useGlassEnvironment(host,"switch")
  const [progress,setProgress] = React.useState(0)
  const motion = React.useMemo(()=>createGlassPressMotion(setProgress),[])
  React.useEffect(()=>()=>motion.dispose(),[motion])
  React.useLayoutEffect(()=>{ if (pressed) motion.press(); else motion.release() },[motion,pressed])
  const fraction = position/Math.max(1,travel)
  const style:React.CSSProperties = {
    color:"color-mix(in srgb, var(--primary-foreground) "+(100*fraction)+"%, var(--mui-glass-thumb,var(--popover)))",
    backgroundColor:"color-mix(in srgb, var(--mui-switch-on,var(--primary)) "+(100*fraction)+"%, var(--mui-glass-off,var(--input)))",
    transition:dragging ? "none" : "background-color var(--motion-color) ease-out, color var(--motion-color) ease-out",
    isolation:"isolate",
    position:"relative",
  }
  return {progress,style, cancel:motion.cancel}
}

export function SwitchGlass({host, w,h,x,excess,dy,progress,dragging}:{
  host:React.RefObject<HTMLElement|null>; w:number; h:number; x:number; excess:number; dy:number; progress:number; dragging:boolean
}) {
  const thumb = React.useRef<HTMLSpanElement>(null)
  const limit = switchPreset.switchOverdrag
  const pullX = limit * Math.tanh(excess / (2 * limit))
  const pullY = limit * Math.tanh(dy / (2 * limit))
  const margin = 14
  const backdrop = React.useCallback((ctx:CanvasRenderingContext2D,width:number,height:number,dpr:number)=>{
    if (!host.current || !thumb.current) return
    const root = host.current.getBoundingClientRect(), rect = thumb.current.getBoundingClientRect()
    ctx.clearRect(0,0,width,height)
    ctx.fillStyle = getComputedStyle(host.current).backgroundColor
    ctx.beginPath()
    ctx.roundRect((root.x-rect.x+margin)*dpr,(root.y-rect.y+margin)*dpr,root.width*dpr,root.height*dpr,root.height*dpr/2)
    ctx.fill()
  },[host])
  return <span ref={thumb} data-slot="switch-thumb" className="pointer-events-none relative block rounded-full"
    style={{width:w,height:h,translate:`${x+pullX}px ${pullY}px`,transition:dragging?"none":"translate var(--motion-press) var(--motion-switch)",
      boxShadow:"0 1px 3px rgb(0 0 0 / "+(.12*(1-progress))+")"}}>
    <GlassLens restBody="jade" bodyProgress={progress} jadeColor="currentColor" live motion={5} motionReference={host} browserBackdrop backdrop={backdrop}
      lens={progress} className="absolute -inset-[14px] [--glass-rim-light:#c7c7ca] [--glass-rim-top:0.85] [--glass-rim-bottom:0.7] [--glass-lens-band:var(--switch-band)] [--glass-lens-bend:var(--switch-bend)] [--glass-lens-decay:var(--switch-decay)] [--glass-lens-compress:var(--switch-compress)] [--glass-lens-chroma:var(--switch-chroma)] [--glass-body-shade:var(--switch-shade)]"
      shapes={[{cx:margin+w/2,cy:margin+h/2,hw:w/2+h*switchPreset.switchGrow*progress,hh:h/2,radius:h/2,swell:1}]}
      fallback={<span className="absolute inset-[14px] rounded-full bg-current/40 ring-1 ring-foreground/15" />} />
  </span>
}

import * as React from "react"
import { cn } from "@/lib/utils"
import { Switch as SwitchPrimitive } from "radix-ui"
import { classicalFocusRing } from "@/styles/surfaces/classical"
import { SwitchGlass, switchInset, useSwitchGlass } from "@/styles/surfaces/switch-glass"

const SIZES = {
  sm: { trackW: 24, trackH: 14, thumbW: 16, thumbH: 11 },
  md: { trackW: 32, trackH: 16, thumbW: 20, thumbH: 13 },
  lg: { trackW: 40, trackH: 20, thumbW: 24, thumbH: 17 },
} as const

function Switch({
  className, size = "md", checked: controlled, defaultChecked, onCheckedChange, disabled, style, ref,
  onPointerDown,onPointerUp,onPointerMove,onPointerCancel,onLostPointerCapture,onKeyDown,onKeyUp,onBlur,...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & { size?: keyof typeof SIZES }) {
  const { trackW,trackH,thumbW,thumbH } = SIZES[size]
  const [inner,setInner] = React.useState(defaultChecked ?? false)
  const checked = controlled ?? inner
  const root = React.useRef<HTMLButtonElement>(null)
  React.useImperativeHandle(ref,()=>root.current!)
  const [width,setWidth] = React.useState<number>(trackW)
  React.useLayoutEffect(()=>{
    const el = root.current!
    const ro = new ResizeObserver(()=>setWidth(el.clientWidth))
    ro.observe(el)
    return ()=>ro.disconnect()
  },[])
  const travel = Math.max(0,width-thumbW-2*switchInset)
  const [pressed,setPressed] = React.useState(false)
  const [preview,setPreview] = React.useState<number|null>(null)
  const [pullY,setPullY] = React.useState(0)
  const drag = React.useRef<{id:number; start:number; top:number; origin:number; moved:boolean}|null>(null)
  const swallow = React.useRef(false)
  const position = Math.max(0,Math.min(travel,preview ?? (checked ? travel : 0)))
  const glass = useSwitchGlass(root,pressed,position,travel,preview!==null)
  function commit(next:boolean) {
    if (disabled || next === checked) return
    if (controlled === undefined) setInner(next)
    onCheckedChange?.(next)
  }
  function cancel() {
    if (!drag.current && !pressed) return
    if (drag.current) swallow.current = true
    drag.current = null
    setPullY(0)
    setPreview(null)
    setPressed(false)
    glass.cancel()
  }
  React.useEffect(()=>{ if (disabled) cancel() },[disabled])
  function move(e:React.PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX-d.start
    const dy = e.clientY-d.top
    if (dx || dy || preview !== null) {
      setPreview(d.origin+dx)
      setPullY(dy)
    }
    if (Math.abs(dx)>3) d.moved = true
    return d.moved ? Math.max(0,Math.min(travel,d.origin+dx)) : undefined
  }
  return <SwitchPrimitive.Root {...props} ref={root} data-slot="switch" checked={checked} disabled={disabled}
    onCheckedChange={commit}
    onClickCapture={e=>{
      if (swallow.current && e.detail !== 0) { swallow.current=false; e.preventDefault(); return }
      props.onClickCapture?.(e)
    }}
    onPointerDown={e=>{
      onPointerDown?.(e)
      if (disabled || e.defaultPrevented || !e.isPrimary || e.button || drag.current) return
      swallow.current = false
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = {id:e.pointerId,start:e.clientX,top:e.clientY,origin:position,moved:false}
      setPressed(true)
    }}
    onPointerMove={e=>{ onPointerMove?.(e); move(e) }}
    onPointerUp={e=>{
      onPointerUp?.(e)
      if (drag.current?.id!==e.pointerId) return
      const x = move(e)
      drag.current=null
      setPullY(0)
      setPreview(null)
      setPressed(false)
      if (x !== undefined) { swallow.current=true; commit(x>travel/2) }
    }}
    onPointerCancel={e=>{ onPointerCancel?.(e); if (drag.current?.id===e.pointerId) cancel() }}
    onLostPointerCapture={e=>{ onLostPointerCapture?.(e); if (drag.current?.id===e.pointerId) cancel() }}
    onKeyDown={e=>{onKeyDown?.(e); if (!disabled && (e.key===" " || e.key==="Enter")) setPressed(true)}}
    onKeyUp={e=>{onKeyUp?.(e); setPressed(false)}}
    onBlur={e=>{onBlur?.(e); cancel()}}
    style={{width:trackW,height:trackH,...glass.style,...style}}
    className={cn("peer inline-flex shrink-0 items-center rounded-full shadow-xs outline-none select-none touch-none disabled:cursor-not-allowed disabled:opacity-[var(--state-disabled)]",classicalFocusRing,className)}>
    <SwitchPrimitive.Thumb asChild>
      <span className="contents">
        <SwitchGlass host={root} w={thumbW} h={thumbH} x={switchInset+position} excess={(preview ?? position)-position} dy={pullY} progress={glass.progress} dragging={preview!==null}/>
      </span>
    </SwitchPrimitive.Thumb>
  </SwitchPrimitive.Root>
}
export { Switch }

import * as React from "react"
import { cn } from "@/lib/utils"
import { Slider as SliderPrimitive } from "radix-ui"
import { SliderGlass, sliderThumbSize, sliderThumbSurface } from "@/styles/surfaces/slider-glass"

type ThumbLabel = Pick<React.AriaAttributes, "aria-label" | "aria-labelledby" | "aria-valuetext">

function SliderThumb({ pressed, ...label }: ThumbLabel & { pressed: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  return (
    <SliderPrimitive.Thumb
      ref={ref}
      {...label}
      data-slot="slider-thumb"
      className={cn("relative block shrink-0 rounded-full transition-[color,box-shadow] focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-[var(--state-disabled)]", sliderThumbSurface)}
      style={sliderThumbSize}
    >
      <SliderGlass thumbRef={ref} pressed={pressed} />
    </SliderPrimitive.Thumb>
  )
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) {
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max]
  )

  // Radix 在点击轨道或跨过区间另一端时，会把焦点移到实际操作的滑块。
  const pointer = React.useRef<number | null>(null)
  const [active, setActive] = React.useState(-1)
  function selectThumb(target: EventTarget, root: HTMLElement) {
    const thumb = target instanceof Element ? target.closest('[data-slot="slider-thumb"]') : null
    if (thumb) setActive(Array.from(root.querySelectorAll('[data-slot="slider-thumb"]')).indexOf(thumb))
  }
  function release(event: React.PointerEvent) {
    if (event.pointerId !== pointer.current) return
    pointer.current = null
    setActive(-1)
  }
  React.useEffect(() => {
    if (props.disabled) {
      pointer.current = null
      setActive(-1)
    }
  }, [props.disabled])

  const single = _values.length === 1
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-[disabled]:opacity-[var(--state-disabled)] data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        className
      )}
      {...props}
      style={{
        ...(props.orientation === "vertical" ? { minWidth: sliderThumbSize.width } : { minHeight: sliderThumbSize.height }),
        ...props.style,
      }}
      onPointerDown={event => {
        props.onPointerDown?.(event)
        if (props.disabled || event.defaultPrevented || !event.isPrimary) return
        pointer.current = event.pointerId
        selectThumb(event.target, event.currentTarget)
      }}
      onFocus={event => {
        props.onFocus?.(event)
        if (pointer.current !== null) selectThumb(event.target, event.currentTarget)
      }}
      onGotPointerCapture={event => {
        props.onGotPointerCapture?.(event)
        const focused = event.currentTarget.ownerDocument.activeElement
        if (pointer.current === event.pointerId && focused && event.currentTarget.contains(focused))
          selectThumb(focused, event.currentTarget)
      }}
      onPointerUp={event => { release(event); props.onPointerUp?.(event) }}
      onPointerCancel={event => { release(event); props.onPointerCancel?.(event) }}
      onLostPointerCapture={event => { release(event); props.onLostPointerCapture?.(event) }}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          "relative grow overflow-hidden rounded-full bg-muted data-[orientation=horizontal]:h-2 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2"
        )}
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className={cn(
            "absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          )}
        />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderThumb key={index} pressed={!props.disabled && active === index}
          {...(single && {
            "aria-label": props["aria-label"],
            "aria-labelledby": props["aria-labelledby"],
            "aria-valuetext": props["aria-valuetext"],
          })}
        />
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }

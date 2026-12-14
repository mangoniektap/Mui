import * as React from "react"
import { Textarea } from "./textarea"
import "./writing-field.css"

type WritingFieldProps = {
  value: string
  onValueChange: (value: string) => void
  label: string
  className?: string
  autoFocus?: boolean
}

/** 输入法、选区和撤销均由原生文本域处理。只在提交新字时短暂绘制动画副本。 */
export function WritingField({ value, onValueChange, label, className, autoFocus }: WritingFieldProps) {
  const composing = React.useRef(false)
  const serial = React.useRef(0)
  const [ink, setInk] = React.useState<{ start: number; end: number; key: number; follow: boolean }>()
  const mark = React.useRef<HTMLSpanElement>(null)

  function reveal(el: HTMLTextAreaElement, inserted: string) {
    const end = el.selectionStart
    if (!inserted || !end || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setInk(undefined)
      return
    }
    setInk({ start: Math.max(0, end - inserted.length), end, key: ++serial.current, follow: inserted.includes("\n") })
  }
  React.useLayoutEffect(() => {
    if (!ink) return
    if (ink.follow) mark.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    const timer = setTimeout(() => setInk(undefined), 200)
    return () => clearTimeout(timer)
  }, [ink])

  return (
    <div data-slot="writing-field" className={className}>
      <Textarea plain rows={1} autoFocus={autoFocus} aria-label={label} placeholder={label}
        spellCheck={false} value={value} data-writing={ink ? "" : undefined}
        onCompositionStart={() => { composing.current = true; setInk(undefined) }}
        onCompositionEnd={event => {
          composing.current = false
          reveal(event.currentTarget, event.data)
        }}
        onChange={event => {
          const el = event.currentTarget
          const native = event.nativeEvent as InputEvent
          onValueChange(el.value)
          if (composing.current || native.isComposing) return
          const start = Math.max(0, el.selectionStart - Math.max(0, el.value.length - value.length))
          reveal(el, native.inputType === "insertLineBreak" ? "\n" : native.data ?? el.value.slice(start, el.selectionStart))
        }}
      />
      {ink && <div aria-hidden="true" data-writing-mirror="">
        {value.slice(0, ink.start)}
        <span key={ink.key} data-writing-ink="" data-bulk={ink.end - ink.start > 24 || undefined}>{value.slice(ink.start, ink.end)}</span>
        {ink.follow && <span ref={mark} style={{scrollMarginBlock:"5rem"}}>{"\u200b"}</span>}
        {value.slice(ink.end)}
      </div>}
    </div>
  )
}

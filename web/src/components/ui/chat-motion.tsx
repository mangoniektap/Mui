import "../../styles/presets/chat.css"
import { chatPreset } from "../../styles/presets/values.ts"
import { tokens as T } from "../../styles/tokens/system.ts"
import { advanceFollow } from "./chat-follow"
import * as React from "react"
import { GlassContent } from "@/styles/surfaces/glass-content"
import "./chat-motion.css"

/** 只替换纯文本或简单标签内的文字，交互节点及富文本保持原有结构。 */
export function chatContent(children: React.ReactNode): React.ReactNode {
  if (typeof children === "string" || typeof children === "number")
    return <GlassContent id={children}>{children}</GlassContent>
  if (React.isValidElement<{children?:React.ReactNode}>(children) && children.type === "span") {
    const label = children.props.children
    if (typeof label === "string" || typeof label === "number")
      return React.cloneElement(children, {}, chatContent(label))
  }
  if (Array.isArray(children)) return React.Children.map(children, chatContent)
  return children
}

/** 记录容器内相对位置，消息滚动时不把视口的位移算成重排。 */
export function useChatLayout(ref?: React.Ref<HTMLDivElement>) {
  const host = React.useRef<HTMLDivElement>(null)
  const previous = React.useRef(new Map<HTMLElement, [number, number]>())
  const running = React.useRef(new WeakMap<HTMLElement, Animation>())
  React.useImperativeHandle(ref, () => host.current!, [])
  React.useLayoutEffect(() => {
    const root = host.current
    if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const next = new Map<HTMLElement, [number, number]>()
    let delay = 0
    for (const el of Array.from(root.children)) {
      if (!(el instanceof HTMLElement) || el.hasAttribute("data-chat-exit")) continue
      const relative = el.offsetParent === root
      const x = el.offsetLeft - (relative ? 0 : root.offsetLeft), y = el.offsetTop - (relative ? 0 : root.offsetTop)
      const old = previous.current.get(el)
      if (!old && el.dataset.slot === "message-scroller-item") {
        el.style.setProperty("--chat-delay", previous.current.size ? Math.min(chatPreset.motionChatDelayMax, delay) + "ms" : "0ms")
        delay += chatPreset.motionChatStep
      }
      next.set(el, [x,y])
      if (old && (old[0] !== x || old[1] !== y) && el.animate) {
        const current = running.current.get(el)
        const delta = current?.playState === "running" ? getComputedStyle(el).translate.split(" ").map(parseFloat) : []
        current?.cancel()
        const dx = old[0] - x + (delta[0] || 0)
        const dy = old[1] - y + (delta[1] || 0)
        running.current.set(el, el.animate([{translate: `${dx}px ${dy}px`}, {translate:"0px 0px"}],
          {duration:chatPreset.motionChatRow, easing:T.motionSettle}))
      }
    }
    previous.current = next
  })
  return host
}

/** 保留有稳定 key 的离场项，退出期间不再接收焦点和点击。 */
export function useChatList(children: React.ReactNode) {
  type Item = React.ReactElement<Record<string, unknown>>
  const previous = React.useRef<Item[]>([])
  const [exits, setExits] = React.useState<{ item: Item; index: number }[]>([])
  const items = Array.isArray(children) && children.every(child => React.isValidElement(child) && child.key != null)
    ? children as Item[] : null
  React.useLayoutEffect(() => {
    const old = previous.current
    previous.current = items ?? []
    if (!items || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (exits.length) setExits([])
      return
    }
    const keys = new Set(items.map(item => item.key))
    const removed = old.flatMap((item, index) => keys.has(item.key) ? [] : [{ item, index }])
    if (removed.length || exits.some(({ item }) => keys.has(item.key)))
      setExits([...exits.filter(({ item }) => !keys.has(item.key)), ...removed])
  }, [items, exits])
  React.useEffect(() => {
    if (!exits.length) return
    const timer = window.setTimeout(() => setExits([]), T.motionExit)
    return () => window.clearTimeout(timer)
  }, [exits])
  if (!items || (typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return children
  const keys = new Set(items.map(item => item.key))
  const leaving = previous.current.flatMap((item, index) => keys.has(item.key) ? [] : [{item, index}])
  if (!leaving.length && !exits.length) return children
  const result = [...items]
  for (const {item, index} of [...exits, ...leaving]) {
    if (!keys.has(item.key))
      result.splice(index, 0, React.cloneElement(item, { "data-chat-exit": "", inert: true }))
  }
  return result
}

/** 保留速度并更新目标。滚轮、触摸、键盘或拖动滚动条立即接管。 */
export function useChatFollow(ref: React.RefObject<HTMLDivElement | null>, threshold: number | null) {
  React.useLayoutEffect(() => {
    const content = ref.current
    const view = content?.closest<HTMLElement>('[data-slot="message-scroller-viewport"]')
    if (!content || !view || threshold == null) return
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    const end = () => Math.max(0, view.scrollHeight - view.clientHeight)
    let target = end()
    let frame = 0
    let last = 0
    let position = view.scrollTop
    let speed = 0
    const firstItem = () => content.firstElementChild?.hasAttribute("data-message-scroller-spacer")
      ? null : content.firstElementChild
    let first = firstItem()
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = speed = 0
      view.removeAttribute("data-chat-following")
    }
    const tick = (now: number) => {
      const next = advanceFollow(position, speed, target, now - last)
      last = now
      position = next.position
      speed = next.speed
      if (target - position < .5 || reduced.matches) {
        view.scrollTop = target
        stop()
        return
      }
      view.scrollTop = position
      frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(() => {
      const previous = target
      target = end()
      const prepended = first && first !== content.firstElementChild && content.contains(first)
      first = firstItem()
      if (prepended || content.querySelector('[data-scroll-anchor="true"]') || target < previous) {
        stop()
        return
      }
      if (frame || target === previous || previous - view.scrollTop > threshold) return
      position = view.scrollTop
      last = performance.now()
      view.setAttribute("data-chat-following", "")
      frame = requestAnimationFrame(tick)
    })
    resize.observe(content)
    resize.observe(view)
    const events = ["wheel", "touchmove", "keydown", "pointerdown"]
    for (const type of events) view.addEventListener(type, stop, { passive: true })
    return () => {
      stop()
      resize.disconnect()
      for (const type of events) view.removeEventListener(type, stop)
    }
  }, [ref, threshold])
}

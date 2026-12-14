/** 在原生滚动条上动画，保留浏览器的指针捕获、滚轮及键盘行为。 */
export function installScrollbarMotion() {
  let release: (() => void) | undefined
  const animations = new WeakMap<HTMLElement, Animation>()
  function animate(host: HTMLElement, axis: string, pressed: boolean) {
    const name = "--mui-scroll-" + axis
    const from = getComputedStyle(host).getPropertyValue(name) || "0"
    animations.get(host)?.cancel()
    const motion = host.animate([{ [name]: from }, { [name]: pressed ? "1" : "0" }], {
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : pressed ? 160 : 280,
      easing: "cubic-bezier(.22,.61,.36,1)", fill: pressed ? "forwards" : "none",
    })
    animations.set(host, motion)
  }

  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof HTMLElement)) return
    const el = event.target
    if (el.offsetWidth === el.clientWidth && el.offsetHeight === el.clientHeight) return
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height) return
    const x = (event.clientX - box.left) * el.offsetWidth / box.width - el.clientLeft
    const y = (event.clientY - box.top) * el.offsetHeight / box.height - el.clientTop
    const vertical = x >= el.clientWidth || x < 0
    if (!vertical && y < el.clientHeight) return
    const style = getComputedStyle(el)
    const rtl = style.direction === "rtl"
    if (style.scrollbarWidth === "none" || !/^(auto|scroll)$/.test(vertical ? style.overflowY : style.overflowX)) return
    if (vertical && (rtl ? x >= 0 || x < -10 : x < el.clientWidth || x >= el.clientWidth + 10)) return
    const length = vertical ? el.clientHeight : el.clientWidth
    const total = vertical ? el.scrollHeight : el.scrollWidth
    if (total <= length) return
    const size = Math.max(18, length * length / total)
    const offset = vertical ? el.scrollTop : Math.abs(el.scrollLeft)
    const start = offset * (length - size) / (total - length)
    const at = vertical ? y : rtl ? length - x : x
    if (at < start - 1 || at > start + size + 1) return
    release?.()
    const axis = vertical ? "y" : "x"
    animate(el, axis, true)
    release = () => {
      release = undefined
      animate(el, axis, false)
    }
  }
  const up = () => release?.()
  window.addEventListener("pointerdown", down, true)
  window.addEventListener("pointerup", up, true)
  window.addEventListener("pointercancel", up, true)
  window.addEventListener("blur", up)
  return () => {
    up()
    window.removeEventListener("pointerdown", down, true)
    window.removeEventListener("pointerup", up, true)
    window.removeEventListener("pointercancel", up, true)
    window.removeEventListener("blur", up)
  }
}

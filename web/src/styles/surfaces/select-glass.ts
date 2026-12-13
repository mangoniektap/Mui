import { useCallback } from "react"

/** Radix 先按原尺寸定位，入场只揭开选中行两侧的玻璃，文字坐标不参与缩放。 */
export function useSelectReveal(aligned: boolean) {
  return useCallback((viewport: HTMLDivElement | null) => {
    const panel = viewport?.closest<HTMLElement>('[data-slot="select-content"]')
    if (!panel || !viewport) return
    let reveal: Animation | undefined
    let palette: MutationObserver | undefined
    let trigger: HTMLElement | null = null
    const frame = requestAnimationFrame(() => {
      if (panel.dataset.state !== "open") return
      if (panel.id) {
        trigger = document.querySelector<HTMLElement>(`[data-slot="select-trigger"][aria-controls="${CSS.escape(panel.id)}"]`)
      }
      if (trigger) {
        if (aligned) trigger.setAttribute("data-glass-covered", "")
        // Portal 不继承触发器的 CSS 变量，打开期间保持同一套局部配色。
        const source = trigger.style
        const sync = () => {
          for (const prop of ["--mui-glass-tint", "--mui-glass-ink", "--mui-glass-subtle"]) {
            const value = source.getPropertyValue(prop)
            if (panel.style.getPropertyValue(prop) !== value) panel.style.setProperty(prop, value)
          }
        }
        sync()
        palette = new MutationObserver(sync)
        palette.observe(trigger, { attributes: true, attributeFilter: ["style"] })
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
      const item = viewport.querySelector<HTMLElement>('[data-slot="select-item"][data-state="checked"]')
        ?? viewport.querySelector<HTMLElement>('[data-slot="select-item"]:not([data-disabled])')
      const box = panel.getBoundingClientRect()
      const row = item?.getBoundingClientRect()
      const center = aligned && row ? row.top + row.height / 2 - box.top :
        panel.dataset.side === "top" ? box.height : 0
      const half = (row?.height ?? 32) / 2 + 2
      const top = Math.max(0, center - half)
      const bottom = Math.max(0, box.height - center - half)
      reveal = panel.animate([
        { clipPath: "inset(" + top + "px 0 " + bottom + "px 0 round 18px)", opacity: .55 },
        { clipPath: "inset(0px 0 0px 0 round 10px)", opacity: 1, offset: .82 },
        { clipPath: "inset(-16px round 8px)", opacity: 1 },
      ], {duration: 235, easing: "cubic-bezier(.25,.45,.22,1)"})
    })
    return () => {
      cancelAnimationFrame(frame)
      palette?.disconnect()
      reveal?.cancel()
      trigger?.removeAttribute("data-glass-covered")
    }
  }, [aligned])
}

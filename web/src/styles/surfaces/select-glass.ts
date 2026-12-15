import { useCallback } from "react"

/** Radix 先按原尺寸定位，入场只揭开选中行两侧的玻璃，文字坐标不参与缩放。 */
export function useSelectReveal(place?: (
  panel: HTMLElement, viewport: HTMLElement, trigger: HTMLElement, item: HTMLElement,
) => "aligned" | "above" | "below") {
  return useCallback((viewport: HTMLDivElement | null) => {
    const panel = viewport?.closest<HTMLElement>('[data-slot="select-content"]')
    if (!panel || !viewport) return
    panel.setAttribute("data-measuring", "")
    let reveal: Animation | undefined
    let palette: MutationObserver | undefined
    let layout: MutationObserver | undefined
    let trigger: HTMLElement | null = null
    const frame = requestAnimationFrame(() => {
      if (panel.dataset.state !== "open") return
      if (panel.id) {
        trigger = document.querySelector<HTMLElement>(`[role="combobox"][aria-controls="${CSS.escape(panel.id)}"]`)
      }
      const item = viewport.querySelector<HTMLElement>('[data-slot="select-item"][data-state="checked"]')
        ?? viewport.querySelector<HTMLElement>('[data-slot="select-item"]:not([data-disabled])')
        ?? viewport.querySelector<HTMLElement>('[data-slot="select-item"]')
      const placement = place && trigger && item ? place(panel, viewport, trigger, item) : undefined
      if (placement && panel.parentElement && trigger && item && place) {
        const wrapper = panel.parentElement
        const anchor = trigger
        // Radix can run its layout effect again after a parent render while the list is open.
        layout = new MutationObserver(() => {
          if (wrapper.style.minHeight === "0px" || panel.dataset.state !== "open") return
          const side = place(panel, viewport, anchor, item)
          anchor.toggleAttribute("data-glass-covered", side === "aligned")
        })
        layout.observe(wrapper, { attributes: true, attributeFilter: ["style"] })
      }
      if (trigger) {
        if (placement === "aligned") trigger.setAttribute("data-glass-covered", "")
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
      panel.removeAttribute("data-measuring")
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
      const box = panel.getBoundingClientRect()
      const row = item?.getBoundingClientRect()
      const center = placement === "aligned" && row ? row.top + row.height / 2 - box.top :
        placement === "above" || panel.dataset.side === "top" ? box.height : 0
      const half = (row?.height ?? 32) / 2 + 2
      const top = Math.max(0, center - half)
      const bottom = Math.max(0, box.height - center - half)
      reveal = panel.animate([
        { clipPath: "inset(" + top + "px 0 " + bottom + "px 0 round 18px)" },
        { clipPath: "inset(0px 0 0px 0 round 10px)", offset: .82 },
        { clipPath: "inset(-16px round 8px)" },
      ], {duration: 235, easing: "cubic-bezier(.25,.45,.22,1)"})
    })
    return () => {
      cancelAnimationFrame(frame)
      panel.removeAttribute("data-measuring")
      layout?.disconnect()
      palette?.disconnect()
      reveal?.cancel()
      trigger?.removeAttribute("data-glass-covered")
    }
  }, [place])
}

import { useCallback } from "react"

/** Radix 按原尺寸定位，展开与收起共用触发器所在的裁剪区域，不缩放文字。 */
export function useSelectReveal(place?: (
  panel: HTMLElement, viewport: HTMLElement, trigger: HTMLElement, item: HTMLElement,
) => "aligned" | "above" | "below") {
  return useCallback((viewport: HTMLDivElement | null) => {
    const panel = viewport?.closest<HTMLElement>('[data-slot="select-content"]')
    if (!panel || !viewport) return
    panel.setAttribute("data-measuring", "")
    let palette: MutationObserver | undefined
    let releaseLayout: (() => void) | undefined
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
        // Radix 关闭时也会重新定位并写回默认边距。退出期间保持最后一次排版，
        // 不再按新选中项移动面板或把已滚动的列表拉回原位。
        let positioned = wrapper.style.cssText
        let scroll = viewport.scrollTop
        const rememberScroll = () => {
          if (panel.dataset.state === "open") scroll = viewport.scrollTop
        }
        viewport.addEventListener("scroll", rememberScroll)
        const layout = new MutationObserver(() => {
          if (wrapper.style.minHeight === "0px") return
          if (panel.dataset.state === "closed") {
            wrapper.style.cssText = positioned
            viewport.scrollTop = scroll
            return
          }
          const side = place(panel, viewport, anchor, item)
          positioned = wrapper.style.cssText
          anchor.toggleAttribute("data-glass-covered", side === "aligned")
        })
        layout.observe(wrapper, { attributes: true, attributeFilter: ["style"] })
        releaseLayout = () => {
          layout.disconnect()
          viewport.removeEventListener("scroll", rememberScroll)
        }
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
      const box = panel.getBoundingClientRect()
      const row = item?.getBoundingClientRect()
      const center = placement === "aligned" && row ? row.top + row.height / 2 - box.top :
        placement === "above" || panel.dataset.side === "top" ? box.height : 0
      const half = (row?.height ?? 32) / 2 + 2
      const top = Math.max(0, center - half)
      const bottom = Math.max(0, box.height - center - half)
      panel.style.setProperty("--select-collapsed", `inset(${top}px 0 ${bottom}px 0 round 18px)`)
      // 先提交起始轮廓，随后由同一条 CSS 过渡处理快速反向操作。
      void getComputedStyle(panel).clipPath
      panel.removeAttribute("data-measuring")
    })
    return () => {
      cancelAnimationFrame(frame)
      panel.removeAttribute("data-measuring")
      releaseLayout?.()
      palette?.disconnect()
      trigger?.removeAttribute("data-glass-covered")
    }
  }, [place])
}

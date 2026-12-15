export type SelectPlacement = "aligned" | "above" | "below"

type Bounds = { top: number; bottom: number }

/** Prefer the selected baseline. Only move the menu off the trigger when it would clip. */
export function selectPosition(anchor: Bounds, bounds: Bounds, height: number, center: number) {
  const ideal = (anchor.top + anchor.bottom) / 2 - center
  const last = bounds.bottom - height
  const below = anchor.bottom + 4
  const above = anchor.top - 4 - height
  if (ideal < bounds.top && below <= last) return { top: below, placement: "below" as const }
  if (ideal > last && above >= bounds.top) return { top: above, placement: "above" as const }
  return { top: Math.max(bounds.top, Math.min(ideal, last)), placement: "aligned" as const }
}

/** Radix owns focus and horizontal text alignment. Resolve the initial scroll before revealing. */
export function placeSelect(panel: HTMLElement, viewport: HTMLElement, trigger: HTMLElement, item: HTMLElement): SelectPlacement {
  const wrapper = panel.parentElement
  if (!wrapper) return "aligned"
  const visual = window.visualViewport
  const top = (visual?.offsetTop ?? 0) + 10
  const available = Math.max(1, Math.floor((visual?.height ?? window.innerHeight) - 20))
  const bounds = { top, bottom: top + available }
  const anchor = trigger.getBoundingClientRect()
  const width = Math.max(1, (visual?.width ?? window.innerWidth) - 20)
  const left = (visual?.offsetLeft ?? 0) + 10
  const box = panel.getBoundingClientRect()
  if (box.width > width || box.left < left || box.right > left + width) {
    const fitted = Math.min(width, box.width)
    Object.assign(wrapper.style, {
      left: Math.max(left, Math.min(box.left, left + width - fitted)) + "px",
      right: "auto", minWidth: "0px", width: fitted + "px",
    })
    panel.style.minWidth = "0px"
    panel.style.overflowWrap = "anywhere"
  }
  const style = getComputedStyle(viewport)
  const padding = parseFloat(style.paddingTop)
  const trim = panel.offsetHeight - viewport.offsetHeight
  const full = viewport.scrollHeight + trim
  let height = full
  let scroll = 0
  const itemCenter = viewport.offsetTop + panel.clientTop + item.offsetTop + item.offsetHeight / 2

  if (full > available) {
    // Include group labels and separators in the measured window, not a guessed row height.
    const rows = Array.from(viewport.querySelectorAll<HTMLElement>(
      '[data-slot="select-item"],[data-slot="select-label"],[data-slot="select-separator"]',
    ))
    const selected = rows.indexOf(item)
    let first = selected
    let last = selected
    const room = available - trim - padding - parseFloat(style.paddingBottom)
    const span = (a: number, b: number) => rows[b].offsetTop + rows[b].offsetHeight - rows[a].offsetTop
    const desired = (anchor.top + anchor.bottom) / 2 - top
    while (true) {
      const up = first > 0 && span(first - 1, last) <= room
      const down = last + 1 < rows.length && span(first, last + 1) <= room
      if (!up && !down) break
      if (up && (!down || itemCenter - (rows[first - 1].offsetTop - padding) <= desired)) first--
      else last++
    }
    scroll = Math.max(0, rows[first].offsetTop - padding)
    height = Math.min(available, span(first, last) + available - room)
  }
  const result = selectPosition(anchor, bounds, height, itemCenter - scroll)
  // A fixed height ceiling also prevents Radix expanding a scrolled menu through the window edge.
  Object.assign(wrapper.style, {
    top: result.top + "px", bottom: "auto", marginBlock: "0px",
    minHeight: "0px", height: height + "px", maxHeight: height + "px",
  })
  viewport.scrollTop = scroll
  return result.placement
}

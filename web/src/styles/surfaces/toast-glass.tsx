import "../presets/toast.css"
import "./toast-glass.css"
import { useLayoutEffect, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { InputGlass } from "./input-glass"

/** Sonner 管理通知的增删与手势。仅向标准通知插入无交互的玻璃面板。 */
export function ToastGlass({ host }: { host: RefObject<HTMLElement | null> }) {
  const [panels, setPanels] = useState<{ element: HTMLElement; key: number }[]>([])
  useLayoutEffect(() => {
    const root = host.current
    if (!root) return
    const keys = new WeakMap<HTMLElement, number>()
    let serial = 0
    const sync = () => {
      const next = Array.from(root.querySelectorAll<HTMLElement>('[data-sonner-toast][data-styled="true"]'))
      const entries = next.map(element => {
        if (!keys.has(element)) keys.set(element, ++serial)
        return { element, key: keys.get(element)! }
      })
      setPanels(prev => prev.length === next.length && prev.every((entry, i) => entry.element === next[i]) ? prev : entries)
    }
    const observer = new MutationObserver(sync)
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-styled"] })
    sync()
    return () => observer.disconnect()
  }, [host])
  return panels.map(({ element, key }) => createPortal(<InputGlass panel />, element, key))
}

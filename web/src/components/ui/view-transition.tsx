import { flushSync } from "react-dom"
import { GlassContent, useGlassSwap } from "@/styles/surfaces/glass-content"
import "./view-transition.css"

export { GlassContent as AnimatedContent, useGlassSwap as useContentSwap }

/** 切换布局时只保留旧画面，不复制可编辑节点、焦点或事件。 */
export function transitionView(change: () => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
    change()
    return
  }
  if (!document.startViewTransition) {
    flushSync(change)
    document.body.animate([{ opacity: .65 }, { opacity: 1 }], { duration: 180, easing: "ease-out" })
    return
  }
  const root = document.documentElement
  root.dataset.muiTransition = ""
  const transition = document.startViewTransition(() => flushSync(change))
  running = transition
  const finish = () => {
    if (running !== transition) return
    delete root.dataset.muiTransition
    running = undefined
  }
  void transition.finished.then(finish, finish)
}

let running: ViewTransition | undefined

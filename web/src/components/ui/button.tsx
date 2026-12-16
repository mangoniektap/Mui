import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { glassSlots } from "@/styles/surfaces/glass-content"
import { useButtonGlass } from "@/styles/surfaces/button-glass"
import { Slot } from "radix-ui"
import { classicalFocusRing, classicalInvalidRing } from "@/styles/surfaces/classical"

const buttonVariants = cva(
  `mui-button-preset inline-flex shrink-0 items-center justify-center gap-[var(--space-sm)] rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none ${classicalFocusRing} disabled:pointer-events-none disabled:opacity-[var(--state-disabled)] ${classicalInvalidRing} [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4`,
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        // 外层卡片或列表行负责悬浮底色，内部操作仅保留焦点与点击行为。
        plain: "",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--size-button)] px-[var(--space-lg)] py-[var(--space-sm)] has-[>svg]:px-[var(--space-md)]",
        xs: "h-[var(--size-button-xs)] gap-1 rounded-md px-[var(--space-sm)] text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-[var(--size-control)] gap-1.5 rounded-md px-[var(--space-md)] has-[>svg]:px-2.5",
        lg: "h-[var(--size-button-lg)] rounded-md px-6 has-[>svg]:px-[var(--space-lg)]",
        icon: "size-[var(--size-button)]",
        "icon-xs": "size-[var(--size-button-xs)] rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-[var(--size-control)]",
        "icon-lg": "size-[var(--size-button-lg)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  animateContent = true,
  children,
  ref,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** 关闭时保留子元素的原始布局，不添加动画包装层。 */
    animateContent?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  const host = React.useRef<HTMLButtonElement>(null)
  const bind = React.useCallback((node: HTMLButtonElement | null) => {
    host.current = node
    if (typeof ref === "function") return ref(node)
    if (ref) ref.current = node
  }, [ref])
  const glass = variant && variant !== "link" && variant !== "ghost" && variant !== "plain"
  const optics = useButtonGlass(host,variant,props.disabled)
  return (
    <Comp
      ref={bind}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant: glass ? null : variant, size }),
        glass && "mui-button-glass rounded-full", className)}
      {...props}
    >
      {optics}
      {asChild ? <Slot.Slottable>{children}</Slot.Slottable> : animateContent ? glassSlots(children) : children}
    </Comp>
  )
}

export { Button, buttonVariants }

import * as React from "react"
import { cn } from "@/lib/utils"
import { addDays, addMonths, addYears, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import {
  DayPicker,
  Week,
  getDefaultClassNames,
  type DayButton,
  type WeekProps,
} from "react-day-picker"

import { Button } from "@/components/ui/button"

type CalendarView = "week" | "month" | "year"
const calendarViews: CalendarView[] = ["week", "month", "year"]

type DayCalendarProps = React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}

type CalendarProps = DayCalendarProps & {
  /** 在标题上滚动可切换周、月、年视图 */
  wheelViews?: boolean
}

function Calendar({ wheelViews = false, ...props }: CalendarProps) {
  return wheelViews ? <CalendarViews {...props} /> : <MonthCalendar {...props} />
}

/** 周视图沿用 DayPicker 日期格，年视图使用共享按钮选择月份 */
function CalendarViews({ className, ...props }: DayCalendarProps) {
  const [view, setView] = React.useState<CalendarView>("month")
  const [anchor, setAnchor] = React.useState(() => props.month ?? props.defaultMonth ?? props.today ?? new Date())
  const date = props.month && !isSameMonth(props.month, anchor) ? props.month : anchor
  const language = props.locale?.code
  const chinese = language?.startsWith("zh")
  const weekStart = startOfWeek(date, {
    weekStartsOn: props.ISOWeek ? 1 : props.weekStartsOn ?? props.locale?.options?.weekStartsOn ?? 0,
  })
  const weekEnd = addDays(weekStart, 6)
  const start = props.startMonth && startOfMonth(props.startMonth)
  const end = props.endMonth && startOfMonth(props.endMonth)

  function withinBounds(candidate: Date) {
    const month = startOfMonth(candidate)
    return (!start || month >= start) && (!end || month <= end)
  }

  function shiftDate(amount: number) {
    const candidate = view === "week" ? addDays(date, amount * 7)
      : view === "year" ? addYears(date, amount)
      : addMonths(date, amount)
    if (view !== "year" || withinBounds(candidate)) return candidate
    if (start && start.getFullYear() === candidate.getFullYear()) return start
    if (end && end.getFullYear() === candidate.getFullYear()) return end
    return candidate
  }

  function changeDate(next: Date) {
    setAnchor(next)
    if (!isSameMonth(date, next)) props.onMonthChange?.(startOfMonth(next))
  }

  const shiftView = React.useCallback((amount: number) => {
    setView((current) => calendarViews[Math.max(0, Math.min(2, calendarViews.indexOf(current) + amount))])
  }, [])
  const wheelTarget = React.useCallback((element: HTMLButtonElement | null) => {
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey) return
      event.preventDefault()
      event.stopPropagation()
      shiftView(event.deltaY < 0 ? 1 : -1)
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [shiftView])

  const title = view === "week"
    ? new Intl.DateTimeFormat(language, { year: "numeric", month: "short", day: "numeric" }).formatRange(weekStart, weekEnd)
    : new Intl.DateTimeFormat(language, { year: "numeric", month: view === "month" ? "long" : undefined }).format(date)
  const originalWeek = props.components?.Week ?? Week
  const VisibleWeek = React.useCallback((weekProps: WeekProps) => {
    if (!weekProps.week.days.some((day) => isSameDay(day.date, date))) return <></>
    const WeekComponent = originalWeek
    return <WeekComponent {...weekProps} />
  }, [date, originalWeek])
  const hidden = Array.isArray(props.hidden) ? props.hidden : props.hidden ? [props.hidden] : []

  return (
    <div
      data-slot="calendar-views"
      className={cn("w-fit min-w-56 rounded-md bg-background p-3 [[data-slot=popover-content]_&]:bg-transparent", className)}
    >
      <div className="mb-2 grid grid-cols-[auto_1fr_auto] items-center">
        {([-1, 1] as const).map((amount) => {
          const previous = amount < 0
          const next = shiftDate(amount)
          const Icon = previous ? ChevronLeftIcon : ChevronRightIcon
          return (
            <Button
              key={amount}
              type="button"
              variant={props.buttonVariant ?? "ghost"}
              size="icon-sm"
              className={cn(previous ? "col-start-1 row-start-1" : "col-start-3 row-start-1", props.hideNavigation && "invisible")}
              disabled={props.disableNavigation || !withinBounds(next)}
              aria-label={previous ? chinese ? "上一个日期范围" : "Previous period" : chinese ? "下一个日期范围" : "Next period"}
              onClick={() => {
                changeDate(next)
                if (previous) props.onPrevClick?.(startOfMonth(next))
                else props.onNextClick?.(startOfMonth(next))
              }}
            >
              <Icon />
            </Button>
          )
        })}
        <Button
          ref={wheelTarget}
          data-calendar-wheel
          type="button"
          variant="ghost"
          size="sm"
          className="col-start-2 row-start-1 justify-self-center"
          aria-label={`${title} · ${chinese ? "切换日历视图" : "Change calendar view"}`}
          onClick={() => setView((current) => calendarViews[(calendarViews.indexOf(current) + 1) % calendarViews.length])}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
            event.preventDefault()
            shiftView(event.key === "ArrowUp" ? 1 : -1)
          }}
        >
          {title}
        </Button>
      </div>
      {view === "year" ? (
        <div role="group" aria-label={chinese ? "月份" : "Months"} className="grid grid-cols-4 gap-1">
          {Array.from({ length: 12 }, (_, month) => {
            const dateInMonth = new Date(date.getFullYear(), month, 1)
            const active = isSameMonth(date, dateInMonth)
            return (
              <Button
                key={month}
                type="button"
                size="sm"
                variant={active ? "default" : "ghost"}
                aria-current={active ? "date" : undefined}
                disabled={!withinBounds(dateInMonth) || (props.disableNavigation && !active)}
                onClick={() => {
                  changeDate(dateInMonth)
                  setView("month")
                }}
              >
                {new Intl.DateTimeFormat(language, { month: "short" }).format(dateInMonth)}
              </Button>
            )
          })}
        </div>
      ) : (
        <MonthCalendar
          {...props}
          className="p-0"
          captionLayout="label"
          hideNavigation
          month={startOfMonth(date)}
          numberOfMonths={1}
          onMonthChange={changeDate}
          showOutsideDays={view === "week" || props.showOutsideDays}
          hidden={view === "week" ? [...hidden, { before: weekStart }, { after: weekEnd }] : props.hidden}
          classNames={{ ...props.classNames, month_caption: "sr-only" }}
          components={view === "week" ? { ...props.components, Week: VisibleWeek } : props.components}
        />
      )}
    </div>
  )
}

function MonthCalendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  formatters,
  components,
  ...props
}: DayCalendarProps) {
  const defaultClassNames = getDefaultClassNames()
  const MonthButton = React.useCallback((props: React.ComponentProps<"button">) => (
    <Button variant={buttonVariant} size="icon" animateContent={false} {...props} />
  ), [buttonVariant])

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "group/calendar bg-background p-3 [--cell-size:--spacing(8)] [[data-slot=card-content]_&]:bg-transparent [[data-slot=popover-content]_&]:bg-transparent",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className
      )}
      captionLayout={captionLayout}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString("default", { month: "short" }),
        ...formatters,
      }}
      classNames={{
        root: cn("w-fit", defaultClassNames.root),
        months: cn(
          "relative flex flex-col gap-4 md:flex-row",
          defaultClassNames.months
        ),
        month: cn("flex w-full flex-col gap-4", defaultClassNames.month),
        nav: cn(
          "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
          defaultClassNames.nav
        ),
        button_previous: cn(
          "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaultClassNames.button_previous
        ),
        button_next: cn(
          "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaultClassNames.button_next
        ),
        month_caption: cn(
          "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          defaultClassNames.month_caption
        ),
        dropdowns: cn(
          "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
          defaultClassNames.dropdowns
        ),
        dropdown_root: cn(
          "relative rounded-md border border-input shadow-xs has-focus:border-ring has-focus:ring-[3px] has-focus:ring-ring/50",
          defaultClassNames.dropdown_root
        ),
        dropdown: cn(
          "absolute inset-0 bg-popover opacity-0",
          defaultClassNames.dropdown
        ),
        caption_label: cn(
          "font-medium select-none",
          captionLayout === "label"
            ? "text-sm"
            : "flex h-8 items-center gap-1 rounded-md pr-1 pl-2 text-sm [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
          defaultClassNames.caption_label
        ),
        month_grid: cn("w-full border-collapse", defaultClassNames.month_grid),
        weekdays: cn("flex", defaultClassNames.weekdays),
        weekday: cn(
          "flex-1 rounded-md text-[0.8rem] font-normal text-muted-foreground select-none",
          defaultClassNames.weekday
        ),
        week: cn("mt-2 flex w-full", defaultClassNames.week),
        week_number_header: cn(
          "w-(--cell-size) select-none",
          defaultClassNames.week_number_header
        ),
        week_number: cn(
          "text-[0.8rem] text-muted-foreground select-none",
          defaultClassNames.week_number
        ),
        day: cn(
          "group/day relative aspect-square h-full w-full p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-md",
          props.showWeekNumber
            ? "[&:nth-child(2)[data-selected=true]_button]:rounded-l-md"
            : "[&:first-child[data-selected=true]_button]:rounded-l-md",
          defaultClassNames.day
        ),
        range_start: cn(
          "rounded-l-md bg-accent",
          defaultClassNames.range_start
        ),
        range_middle: cn("rounded-none", defaultClassNames.range_middle),
        range_end: cn("rounded-r-md bg-accent", defaultClassNames.range_end),
        today: cn(
          "rounded-md bg-accent text-accent-foreground data-[selected=true]:rounded-none",
          defaultClassNames.today
        ),
        outside: cn(
          "text-muted-foreground aria-selected:text-muted-foreground",
          defaultClassNames.outside
        ),
        disabled: cn(
          "text-muted-foreground opacity-50",
          defaultClassNames.disabled
        ),
        hidden: cn("invisible", defaultClassNames.hidden),
        ...classNames,
      }}
      components={{
        Root: ({ className, rootRef, ...props }) => {
          return (
            <div
              data-slot="calendar"
              ref={rootRef}
              className={cn(className)}
              {...props}
            />
          )
        },
        Chevron: ({ className, orientation, ...props }) => {
          if (orientation === "left") {
            return (
              <ChevronLeftIcon className={cn("size-4", className)} {...props} />
            )
          }

          if (orientation === "right") {
            return (
              <ChevronRightIcon
                className={cn("size-4", className)}
                {...props}
              />
            )
          }

          return (
            <ChevronDownIcon className={cn("size-4", className)} {...props} />
          )
        },
        PreviousMonthButton: MonthButton,
        NextMonthButton: MonthButton,
        DayButton: CalendarDayButton,
        WeekNumber: ({ children, ...props }) => {
          return (
            <td {...props}>
              <div className="flex size-(--cell-size) items-center justify-center text-center">
                {children}
              </div>
            </td>
          )
        },
        ...components,
      }}
      {...props}
    />
  )
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  ...props
}: React.ComponentProps<typeof DayButton>) {
  const defaultClassNames = getDefaultClassNames()

  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString()}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-md data-[range-end=true]:rounded-r-md data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-accent data-[range-middle=true]:text-accent-foreground data-[range-start=true]:rounded-md data-[range-start=true]:rounded-l-md data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-accent-foreground [&>span]:text-xs [&>span]:opacity-70",
        defaultClassNames.day,
        className
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
export { zhCN } from "react-day-picker/locale"

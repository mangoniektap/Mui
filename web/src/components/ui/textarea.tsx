import * as React from "react"
import { InputGlassField } from "@/styles/surfaces/input-glass"
import { cn } from "@/lib/utils"

function Textarea({ className, plain, ...props }: React.ComponentProps<"textarea"> & { plain?: boolean }) {
  const control = (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md px-3 py-2 text-base transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "border border-transparent bg-transparent",
        className
      )}
      {...props}
    />
  )
  return <InputGlassField hidden={plain}>{control}</InputGlassField>
}

export { Textarea }

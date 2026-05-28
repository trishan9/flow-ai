"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

const Label = React.forwardRef<HTMLLabelElement, React.ComponentProps<"label">>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={cn("text-[12.5px] font-medium text-foreground/80", className)}
      {...props}
    />
  )
)
Label.displayName = "Label"

export { Label }

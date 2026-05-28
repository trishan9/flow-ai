"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => (
  <Sonner
    theme="light"
    className="toaster group"
    style={
      {
        "--normal-bg": "#fff",
        "--normal-border": "var(--border)",
      } as React.CSSProperties
    }
    {...props}
  />
)

export { Toaster }

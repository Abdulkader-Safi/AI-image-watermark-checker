import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 border text-sm/5 font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-accent-bg-hover",
        outline:
          "border-line-strong bg-transparent text-foreground hover:bg-raised",
        secondary: "border-transparent bg-raised text-foreground hover:bg-raised/80",
        ghost:
          "border-transparent text-muted-foreground hover:bg-raised hover:text-foreground",
        destructive:
          "border-destructive bg-transparent text-destructive hover:bg-destructive/10",
        link: "border-transparent text-accent-text underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3",
        sm: "h-7 px-2.5 text-xs/4",
        icon: "size-7 p-0",
        "icon-sm": "size-7 text-muted-foreground hover:bg-raised hover:text-foreground",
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
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

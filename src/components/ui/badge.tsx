import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "inline-flex h-[18px] w-fit shrink-0 items-center justify-center gap-1.5 border px-1.5 font-mono text-[10px]/[14px] font-normal whitespace-nowrap uppercase focus-visible:border-ring [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-raised text-muted-foreground",
        outline: "border-line bg-transparent text-muted-foreground",
        destructive:
          "border-destructive/60 bg-transparent text-destructive before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        success:
          "border-ok/60 bg-transparent text-ok before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        ghost:
          "border-transparent text-muted-foreground hover:bg-raised hover:text-foreground",
        link: "border-transparent text-accent-text underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }

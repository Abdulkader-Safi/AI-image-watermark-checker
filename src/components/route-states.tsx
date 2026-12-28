import type { ErrorComponentProps } from "@tanstack/react-router"
import { Link, useRouter } from "@tanstack/react-router"
import { Button, buttonVariants } from "@/components/ui/button"

export function RoutePending() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex max-w-xl flex-col gap-3 p-6"
    >
      <span className="sr-only">Loading</span>
      <div className="h-4 w-28 animate-pulse bg-raised" />
      <div className="h-8 w-64 max-w-full animate-pulse bg-raised" />
      <div className="h-24 animate-pulse border border-line bg-raised" />
    </div>
  )
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const message =
    error instanceof Error && error.message
      ? error.message
      : "This route failed to load."

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <p className="font-mono text-[11px] font-medium tracking-[0.04em] text-muted-foreground uppercase">
        Route error
      </p>
      <h1 className="font-heading text-xl/6 font-semibold">
        Something went wrong
      </h1>
      <p className="text-sm/5 text-muted-foreground">{message}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          onClick={() => {
            void router.invalidate()
            reset()
          }}
        >
          Try again
        </Button>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          Go home
        </Link>
      </div>
    </div>
  )
}

export function RouteNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-mono text-5xl/14 font-normal text-muted-foreground">
        404
      </p>
      <h1 className="font-heading text-xl/6 font-semibold">Page not found</h1>
      <p className="text-sm/5 text-muted-foreground">
        This route does not exist, or the item you asked for is gone.
      </p>
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        Go home
      </Link>
    </div>
  )
}

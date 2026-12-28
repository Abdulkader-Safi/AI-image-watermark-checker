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
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="h-8 w-64 max-w-full animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-lg bg-muted" />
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
      <h1 className="font-heading text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">{message}</p>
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
      <p className="font-heading text-5xl font-semibold text-muted-foreground">
        404
      </p>
      <h1 className="font-heading text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">
        This route does not exist, or the item you asked for is gone.
      </p>
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        Go home
      </Link>
    </div>
  )
}

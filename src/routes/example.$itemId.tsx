import type { SearchSchemaInput } from "@tanstack/react-router"
import {
  Link,
  createFileRoute,
  notFound,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router"
import { Button } from "@/components/ui/button"

// Demo route for the router patterns: typed params, a validated search schema,
// a loader, URL-held tab state, and type-safe Link / navigate calls.
type ExampleSearch = { tab: "details" | "activity" }
type ExampleSearchInput = Partial<ExampleSearch> & SearchSchemaInput

const TABS = ["details", "activity"] as const
const DEFAULT_SEARCH: ExampleSearch = { tab: "details" }

function validateExampleSearch(search: ExampleSearchInput): ExampleSearch {
  return { tab: search.tab === "activity" ? "activity" : "details" }
}

export const Route = createFileRoute("/example/$itemId")({
  validateSearch: validateExampleSearch,
  search: { middlewares: [stripSearchParams(DEFAULT_SEARCH)] },
  loader: async ({ params }) => {
    await new Promise((resolve) => setTimeout(resolve, 500))
    if (params.itemId === "missing") throw notFound()
    if (params.itemId === "error") {
      throw new Error('Loader failed for item "error".')
    }
    return {
      itemId: params.itemId,
      name: `Item ${params.itemId}`,
      loadedAt: new Date().toLocaleTimeString(),
    }
  },
  component: ExamplePage,
  pendingComponent: ExamplePending,
})

function ExamplePage() {
  const { itemId } = Route.useParams()
  const { tab } = Route.useSearch()
  const { name, loadedAt } = Route.useLoaderData()
  const navigate = useNavigate()
  const nextId = itemId === "beta" ? "alpha" : "beta"

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          Routing example
        </p>
        <h1 className="font-heading text-2xl font-semibold">{name}</h1>
        <p className="text-sm text-muted-foreground">
          Loaded <code className="font-mono text-foreground">{itemId}</code> in
          the route loader at {loadedAt}.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Example tabs"
        className="flex w-fit gap-1 rounded-lg border border-border bg-muted/50 p-1"
      >
        {TABS.map((value) => (
          <Link
            key={value}
            to="/example/$itemId"
            params={{ itemId }}
            search={{ tab: value }}
            replace
            resetScroll={false}
            role="tab"
            aria-selected={tab === value}
            className={
              tab === value
                ? "rounded-md bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-sm"
                : "rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            }
          >
            {value}
          </Link>
        ))}
      </div>

      <div className="rounded-lg border border-border p-4 text-sm leading-relaxed">
        {tab === "details" ? (
          <p>
            <strong className="font-medium">{name}</strong> was returned by the
            loader. The selected tab is stored in the URL, so this view can be
            shared or reloaded as is.
          </p>
        ) : (
          <p>
            Same route, different tab. Switching tabs only changes the{" "}
            <code className="font-mono text-xs">tab</code> search param.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            void navigate({
              to: "/example/$itemId",
              params: { itemId: nextId },
              search: { tab },
            })
          }
        >
          Load {nextId}
        </Button>
        <Button variant="outline" onClick={() => void navigate({ to: "/" })}>
          Home
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        Visit <code className="font-mono">/example/missing</code> for the
        not-found boundary or <code className="font-mono">/example/error</code>{" "}
        for the error boundary.
      </p>
    </div>
  )
}

function ExamplePending() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex max-w-xl flex-col gap-3 p-6"
    >
      <span className="sr-only">Loading item</span>
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="h-20 animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

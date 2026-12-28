import { createRouter } from "@tanstack/react-router"
import { routeTree } from "./routeTree.gen"

const basepath = import.meta.env.BASE_URL.replace(/\/$/, "") || "/"

export const router = createRouter({
  routeTree,
  basepath,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 30_000,
  defaultPendingMs: 150,
  defaultPendingMinMs: 300,
  scrollRestoration: true,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

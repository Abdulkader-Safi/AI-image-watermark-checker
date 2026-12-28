import { Outlet, createRootRoute } from "@tanstack/react-router"
import {
  RouteError,
  RouteNotFound,
  RoutePending,
} from "@/components/route-states"

export const Route = createRootRoute({
  component: RootLayout,
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
})

function RootLayout() {
  return <Outlet />
}

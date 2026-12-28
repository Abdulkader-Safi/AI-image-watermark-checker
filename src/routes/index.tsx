import { createFileRoute } from "@tanstack/react-router"
import { WatermarkChecker } from "@/features/watermark-checker"

export const Route = createFileRoute("/")({
  component: WatermarkChecker,
})

import { useCallback, useEffect, useRef, useState } from "react"
import type { ChangeEvent } from "react"
import { Link } from "@tanstack/react-router"
import { zipSync } from "fflate"
import {
  IconAlertTriangle,
  IconDownload,
  IconFileSearch,
  IconMoon,
  IconPhotoUp,
  IconSun,
  IconUpload,
  IconX,
} from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import {
  scanImage,
  UnsupportedImageError,
  type Finding,
  type ScanReport,
} from "@/lib/ai-watermark"
import { stripMetadata, uniqueName } from "@/lib/strip-metadata"
import { useTheme } from "@/components/theme-provider"
import { LogoMark } from "@/components/logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

const MAX_FILE_BYTES = 50 * 1024 * 1024

type Result = {
  id: number
  file: File
  name: string
  size: number
  previewUrl: string
  report: ScanReport
}

export function WatermarkChecker() {
  const [items, setItems] = useState<Result[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [cleanError, setCleanError] = useState<string | null>(null)
  const [cleaning, setCleaning] = useState(false)
  const [pending, setPending] = useState(0)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef(0)
  const nextIdRef = useRef(0)
  const urlsRef = useRef<Set<string>>(new Set())
  const { theme, setTheme } = useTheme()
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  const busy = pending > 0

  useEffect(() => {
    const urls = urlsRef.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const addFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return
    const request = requestRef.current
    setErrors([])
    setCleanError(null)

    const accepted: File[] = []
    const rejected: string[] = []
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        rejected.push(`${file.name} is larger than 50 MB.`)
      } else {
        accepted.push(file)
      }
    }
    if (rejected.length > 0) setErrors(rejected)
    if (accepted.length === 0) return

    setPending((count) => count + accepted.length)
    for (const file of accepted) {
      void (async () => {
        try {
          const report = await scanImage(await file.arrayBuffer())
          if (request !== requestRef.current) return
          const previewUrl = URL.createObjectURL(file)
          urlsRef.current.add(previewUrl)
          const id = ++nextIdRef.current
          setItems((prev) => [
            ...prev,
            {
              id,
              file,
              name: file.name,
              size: file.size,
              previewUrl,
              report,
            },
          ])
          setSelectedId((current) => current ?? id)
        } catch (err) {
          if (request !== requestRef.current) return
          setErrors((prev) => [
            ...prev,
            err instanceof UnsupportedImageError
              ? `${file.name}: ${err.message}`
              : `${file.name}: could not be read.`,
          ])
        } finally {
          if (request === requestRef.current) {
            setPending((count) => Math.max(0, count - 1))
          }
        }
      })()
    }
  }, [])

  const clearAll = () => {
    requestRef.current++
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    urlsRef.current.clear()
    setItems([])
    setSelectedId(null)
    setErrors([])
    setCleanError(null)
    setCleaning(false)
    setPending(0)
  }

  const downloadAll = async () => {
    if (items.length === 0) return
    setCleaning(true)
    setCleanError(null)
    try {
      const cleaned: File[] = []
      for (const item of items) {
        const clean = await stripMetadata(item.file)
        const check = await scanImage(await clean.arrayBuffer())
        if (check.findings.length > 0) throw new Error("Metadata left behind")
        cleaned.push(clean)
      }
      if (cleaned.length === 1) {
        saveFile(cleaned[0], cleaned[0].name)
      } else {
        const used = new Set<string>()
        const entries: Record<string, Uint8Array> = {}
        for (const clean of cleaned) {
          entries[uniqueName(clean.name, used)] = new Uint8Array(
            await clean.arrayBuffer()
          )
        }
        saveFile(
          new Blob([zipSync(entries, { level: 0 })], {
            type: "application/zip",
          }),
          "detecter-clean.zip"
        )
      }
    } catch {
      setCleanError("Could not prepare clean copies of these images.")
    } finally {
      setCleaning(false)
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length > 0) void addFiles(files)
  }

  // Window-level listeners so dragging anywhere, including over results,
  // turns the whole page into a drop target.
  useEffect(() => {
    let depth = 0
    const hasFiles = (event: globalThis.DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files")
    const onEnter = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth++
      setDragging(true)
    }
    const onOver = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    }
    const onLeave = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const onDrop = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth = 0
      setDragging(false)
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (files.length > 0) void addFiles(files)
    }
    window.addEventListener("dragenter", onEnter)
    window.addEventListener("dragover", onOver)
    window.addEventListener("dragleave", onLeave)
    window.addEventListener("drop", onDrop)
    return () => {
      window.removeEventListener("dragenter", onEnter)
      window.removeEventListener("dragover", onOver)
      window.removeEventListener("dragleave", onLeave)
      window.removeEventListener("drop", onDrop)
    }
  }, [addFiles])

  const selected = items.find((item) => item.id === selectedId) ?? null

  return (
    <div className="flex min-h-svh flex-col bg-app text-foreground">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        aria-label="Choose images to inspect"
        onChange={onInputChange}
      />

      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-sunken px-4">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 text-foreground"
        >
          <LogoMark className="size-5 shrink-0" />
          <span className="text-xl/6 font-semibold">detecter</span>
          <span className="hidden truncate font-mono text-[10px]/3.5 tracking-[0.04em] text-muted-foreground uppercase sm:inline">
            AI watermark checker
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <span className="hidden font-mono text-[10px]/3.5 tracking-[0.04em] text-muted-foreground uppercase md:inline">
            Local · Nothing uploaded
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
          >
            {isDark ? <IconSun /> : <IconMoon />}
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10">
        <section className="flex flex-col gap-2.5">
          <p className="font-mono text-[11px]/3.5 font-medium tracking-[0.04em] text-muted-foreground uppercase">
            AI image watermark checker
          </p>
          <h1 className="max-w-2xl font-heading text-[28px]/[34px] font-bold tracking-[-0.01em]">
            Is this image AI-generated?
          </h1>
          <p className="max-w-[60ch] text-sm/5 text-muted-foreground">
            Drop one photo or a whole batch. They stay in your browser while we
            read the watermarks, Content Credentials, and metadata that AI tools
            leave behind.
          </p>
        </section>

        {errors.length > 0 && (
          <Alert variant="destructive">
            <IconAlertTriangle />
            <AlertTitle>Some files could not be checked</AlertTitle>
            <AlertDescription>
              <ul className="flex flex-col gap-1">
                {errors.map((message, index) => (
                  <li key={`${message}-${index}`}>{message}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {items.length === 0 && (
          <section className="flex flex-col gap-3">
            <Empty
              aria-busy={busy}
              className="bg-sunken px-6 py-12"
            >
              <EmptyMedia>
                <IconPhotoUp />
              </EmptyMedia>
              <EmptyHeader className="gap-2">
                <EmptyTitle className="text-[28px]/[34px] font-bold tracking-[-0.01em]">
                  Drop images here
                </EmptyTitle>
                <EmptyDescription>
                  JPEG, PNG, WebP, or GIF up to 50 MB each. Drop several at once.
                  Nothing is uploaded.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                >
                  {busy ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <IconUpload data-icon="inline-start" />
                  )}
                  {busy ? "Inspecting…" : "Choose images"}
                </Button>
              </EmptyContent>
            </Empty>

            {busy && (
              <Card role="status" aria-live="polite" className="gap-2.5 p-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-full max-w-md" />
                <Skeleton className="h-3 w-2/3 max-w-sm" />
              </Card>
            )}
          </section>
        )}

        {items.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-xl/6 font-semibold tracking-[-0.005em]">
                  Checked images
                </h2>
                <p className="font-mono text-[11px]/3.5 tracking-[0.04em] text-muted-foreground uppercase">
                  {items.length} {items.length === 1 ? "image" : "images"}
                  {pending > 0 ? ` · inspecting ${pending} more` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  disabled={cleaning}
                  onClick={() => void downloadAll()}
                >
                  {cleaning ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <IconDownload data-icon="inline-start" />
                  )}
                  {cleaning
                    ? "Preparing…"
                    : items.length === 1
                      ? "Download without metadata"
                      : "Download all (.zip)"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => inputRef.current?.click()}
                >
                  <IconUpload data-icon="inline-start" />
                  Add images
                </Button>
                <Button variant="outline" onClick={clearAll}>
                  <IconX data-icon="inline-start" />
                  Clear all
                </Button>
              </div>
            </div>

            {cleanError ? (
              <p role="alert" className="text-xs/4.5 text-destructive">
                {cleanError}
              </p>
            ) : (
              <p className="max-w-[60ch] text-xs/4.5 text-muted-foreground">
                Downloads re-save the pixels into new files with no C2PA, EXIF,
                XMP, or text metadata. Multiple images come as one zip. Invisible
                pixel watermarks such as SynthID may survive, and JPEG or WebP
                copies are re-compressed. GIF copies come out as PNG.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => {
                const isSelected = item.id === selectedId
                return (
                  <Card
                    key={item.id}
                    className={cn(
                      "transition-colors",
                      isSelected
                        ? "border-line-strong bg-raised"
                        : "bg-surface hover:bg-raised"
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(item.id)}
                      className="flex flex-1 flex-col text-left outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <img
                        src={item.previewUrl}
                        alt=""
                        className="aspect-[4/3] w-full bg-sunken object-contain"
                      />
                      <span className="flex items-center justify-between gap-2 border-t border-line p-2.5">
                        <span
                          className="min-w-0 flex-1 truncate font-mono text-[11px]/4"
                          title={item.name}
                        >
                          {item.name}
                        </span>
                        <VerdictBadge report={item.report} />
                      </span>
                    </button>
                  </Card>
                )
              })}
            </div>
          </section>
        )}

        {selected && (
          <section
            aria-label={`Findings for ${selected.name}`}
            className="grid gap-4 border-t border-line pt-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start"
          >
            <Card>
              <img
                src={selected.previewUrl}
                alt={`Preview of ${selected.name}`}
                className="max-h-80 w-full bg-sunken object-contain"
              />
              <CardFooter className="gap-3 border-t border-line">
                <span
                  className="min-w-0 flex-1 truncate font-mono text-[11px]/4 text-foreground"
                  title={selected.name}
                >
                  {selected.name}
                </span>
                <span className="shrink-0 font-mono text-[10px]/3.5 text-muted-foreground uppercase">
                  {selected.report.format} · {formatBytes(selected.size)}
                </span>
              </CardFooter>
            </Card>

            <div className="flex min-w-0 flex-col gap-6">
              <VerdictAlert report={selected.report} />

              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                  <h2 className="font-mono text-[11px]/3.5 font-medium tracking-[0.04em] text-muted-foreground uppercase">
                    What the file contains
                  </h2>
                  <span className="font-mono text-[10px]/3.5 text-muted-foreground uppercase">
                    {selected.report.findings.length}{" "}
                    {selected.report.findings.length === 1
                      ? "finding"
                      : "findings"}
                  </span>
                </div>

                {selected.report.findings.length === 0 ? (
                  <Empty className="bg-sunken px-6 py-8">
                    <EmptyHeader className="gap-2">
                      <EmptyMedia>
                        <IconFileSearch />
                      </EmptyMedia>
                      <EmptyTitle>No watermark metadata</EmptyTitle>
                      <EmptyDescription>
                        No C2PA manifest, IPTC source label, generator field, or
                        prompt chunk was found in this file.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {selected.report.findings.map((finding, index) => (
                      <li key={`${finding.category}-${finding.title}-${index}`}>
                        <FindingCard finding={finding} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        <Alert className="mt-auto gap-2">
          <AlertTitle className="font-mono text-[11px]/3.5 font-medium tracking-[0.04em] text-muted-foreground uppercase">
            What this check can and cannot see
          </AlertTitle>
          <AlertDescription>
            It reads metadata and embedded C2PA Content Credentials (JUMBF) in
            JPEG, PNG, WebP, and GIF files. It does not detect invisible pixel
            watermarks such as Google SynthID and does not verify C2PA
            signatures. A missing watermark is not proof that an image is
            human-made: most platforms strip this data when you download or
            screenshot an image.
          </AlertDescription>
        </Alert>
      </main>

      <footer className="border-t border-line bg-sunken">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2.5 font-mono text-[10px]/3.5 tracking-[0.04em] text-muted-foreground uppercase sm:px-8">
          <span className="size-2 shrink-0 bg-ok" aria-hidden="true" />
          <span>Runs in your browser</span>
          <span aria-hidden="true">·</span>
          <span>Nothing uploaded</span>
          <span aria-hidden="true">·</span>
          <span>C2PA + IPTC + EXIF + XMP</span>
        </div>
      </footer>

      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 flex bg-app/95 p-4 sm:p-8"
        >
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 border border-dashed border-accent-text bg-accent-tint px-6 text-center">
            <div className="flex size-10 items-center justify-center border border-accent-text text-accent-text">
              <IconPhotoUp />
            </div>
            <p className="font-heading text-[28px]/[34px] font-bold tracking-[-0.01em]">
              Drop images to check
            </p>
            <p className="max-w-[60ch] text-sm/5 text-muted-foreground">
              Drop one image or a whole batch. They stay in this browser.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function VerdictBadge({ report }: { report: ScanReport }) {
  if (report.verdict === "ai") {
    return (
      <Badge variant="destructive" className="shrink-0">
        {report.aiGenerated ? "AI generated" : "AI edited"}
      </Badge>
    )
  }
  if (report.hasContentCredentials) {
    return (
      <Badge variant="outline" className="shrink-0">
        Credentials
      </Badge>
    )
  }
  return (
    <Badge variant="success" className="shrink-0">
      No AI signal
    </Badge>
  )
}

function VerdictAlert({ report }: { report: ScanReport }) {
  const ai = report.verdict === "ai"
  const variant = ai
    ? "destructive"
    : report.hasContentCredentials
      ? "default"
      : "success"
  const heading = ai
    ? report.aiGenerated
      ? "AI generation detected"
      : "AI editing detected"
    : "No AI watermark found"
  const description = ai
    ? report.aiGenerated
      ? "This file carries watermark metadata that AI generation tools leave behind."
      : "This file carries metadata showing it was edited or composited with AI."
    : report.hasContentCredentials
      ? "C2PA Content Credentials are present, but nothing readable in them claims AI generation."
      : "Nothing in this file's readable metadata points to AI generation."

  return (
    <Alert variant={variant} className="gap-1">
      <p className="font-mono text-[10px]/3.5 tracking-[0.04em] text-muted-foreground uppercase">
        Verdict
      </p>
      <AlertTitle className="text-[15px]/5">{heading}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

function FindingCard({ finding }: { finding: Finding }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={finding.ai ? "destructive" : "secondary"}>
            {finding.ai
              ? finding.generated === false
                ? "AI edit"
                : "AI signal"
              : "Info"}
          </Badge>
          <Badge variant="outline">{finding.category}</Badge>
        </div>
        <CardTitle>{finding.title}</CardTitle>
        <CardDescription>{finding.detail}</CardDescription>
      </CardHeader>
      {finding.evidence && (
        <CardContent>
          <code className="block border border-line bg-sunken px-3 py-2 font-mono text-xs/5 break-words whitespace-pre-wrap text-muted-foreground">
            {finding.evidence}
          </code>
        </CardContent>
      )}
    </Card>
  )
}

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

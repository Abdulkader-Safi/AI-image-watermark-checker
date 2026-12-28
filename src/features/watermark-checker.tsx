import { useCallback, useEffect, useRef, useState } from "react"
import type { ChangeEvent, DragEvent } from "react"
import { Link } from "@tanstack/react-router"
import {
  IconAlertTriangle,
  IconDownload,
  IconFileSearch,
  IconMoon,
  IconPhotoUp,
  IconRotate,
  IconSun,
  IconUpload,
} from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import {
  scanImage,
  UnsupportedImageError,
  type Finding,
  type ScanReport,
} from "@/lib/ai-watermark"
import { stripMetadata } from "@/lib/strip-metadata"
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
  file: File
  name: string
  size: number
  previewUrl: string
  report: ScanReport
}

export function WatermarkChecker() {
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cleanError, setCleanError] = useState<string | null>(null)
  const [cleaning, setCleaning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef(0)
  const { theme, setTheme } = useTheme()
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  useEffect(() => {
    if (!result) return
    const url = result.previewUrl
    return () => URL.revokeObjectURL(url)
  }, [result])

  const handleFile = useCallback(async (file: File) => {
    const request = ++requestRef.current
    setResult(null)
    setError(null)
    setCleanError(null)
    setCleaning(false)
    setBusy(true)

    if (file.size > MAX_FILE_BYTES) {
      setError("This image is larger than 50 MB. Try a smaller file.")
      setBusy(false)
      return
    }

    try {
      const report = await scanImage(await file.arrayBuffer())
      if (request !== requestRef.current) return
      setResult({
        file,
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
        report,
      })
    } catch (err) {
      if (request !== requestRef.current) return
      setError(
        err instanceof UnsupportedImageError
          ? err.message
          : "Could not read this image. Try another file."
      )
    } finally {
      if (request === requestRef.current) setBusy(false)
    }
  }, [])

  const reset = () => {
    requestRef.current++
    setResult(null)
    setError(null)
    setCleanError(null)
    setCleaning(false)
    setBusy(false)
  }

  const downloadClean = async () => {
    if (!result) return
    setCleaning(true)
    setCleanError(null)
    try {
      const clean = await stripMetadata(result.file)
      const check = await scanImage(await clean.arrayBuffer())
      if (check.findings.length > 0) throw new Error("Metadata left behind")
      const url = URL.createObjectURL(clean)
      const link = document.createElement("a")
      link.href = url
      link.download = clean.name
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setCleanError("Could not prepare a clean copy of this image.")
    } finally {
      setCleaning(false)
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) void handleFile(file)
  }

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(true)
  }

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false)
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void handleFile(file)
  }

  return (
    <div className="flex min-h-svh flex-col bg-app text-foreground">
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
            Upload a photo or illustration. It stays in your browser while we
            read the watermarks, Content Credentials, and metadata that AI tools
            leave behind.
          </p>
        </section>

        {error && (
          <Alert variant="destructive">
            <IconAlertTriangle />
            <AlertTitle>Could not inspect that file</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!result && (
          <section className="flex flex-col gap-3">
            <Empty
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              aria-busy={busy}
              className={cn(
                "bg-sunken px-6 py-12 transition-colors",
                dragging && "border-accent-text bg-accent-tint"
              )}
            >
              <EmptyMedia>
                <IconPhotoUp />
              </EmptyMedia>
              <EmptyHeader className="gap-2">
                <EmptyTitle className="text-[28px]/[34px] font-bold tracking-[-0.01em]">
                  Drop an image here
                </EmptyTitle>
                <EmptyDescription>
                  JPEG, PNG, WebP, or GIF up to 50 MB. Nothing is uploaded.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  aria-label="Choose an image to inspect"
                  onChange={onInputChange}
                />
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
                  {busy ? "Inspecting…" : "Choose image"}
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

        {result && (
          <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
            <Card>
              <img
                src={result.previewUrl}
                alt={`Preview of ${result.name}`}
                className="max-h-80 w-full bg-sunken object-contain"
              />
              <CardFooter className="gap-3 border-t border-line">
                <span
                  className="min-w-0 flex-1 truncate font-mono text-[11px]/4 text-foreground"
                  title={result.name}
                >
                  {result.name}
                </span>
                <span className="shrink-0 font-mono text-[10px]/3.5 text-muted-foreground uppercase">
                  {result.report.format} · {formatBytes(result.size)}
                </span>
              </CardFooter>
            </Card>

            <div className="flex min-w-0 flex-col gap-6">
              <VerdictAlert report={result.report} />

              <section className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                  <h2 className="font-mono text-[11px]/3.5 font-medium tracking-[0.04em] text-muted-foreground uppercase">
                    What the file contains
                  </h2>
                  <span className="font-mono text-[10px]/3.5 text-muted-foreground uppercase">
                    {result.report.findings.length}{" "}
                    {result.report.findings.length === 1
                      ? "finding"
                      : "findings"}
                  </span>
                </div>

                {result.report.findings.length === 0 ? (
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
                    {result.report.findings.map((finding, index) => (
                      <li key={`${finding.category}-${finding.title}-${index}`}>
                        <FindingCard finding={finding} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    disabled={cleaning}
                    onClick={() => void downloadClean()}
                  >
                    {cleaning ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <IconDownload data-icon="inline-start" />
                    )}
                    {cleaning ? "Preparing…" : "Download without metadata"}
                  </Button>
                  <Button variant="outline" onClick={reset}>
                    <IconRotate data-icon="inline-start" />
                    Check another image
                  </Button>
                </div>
                {cleanError ? (
                  <p className="text-xs/4.5 text-destructive">{cleanError}</p>
                ) : (
                  <p className="max-w-[60ch] text-xs/4.5 text-muted-foreground">
                    Re-saves the pixels into a new file with no C2PA, EXIF, XMP,
                    or text metadata. Invisible pixel watermarks such as SynthID
                    may survive, and JPEG or WebP copies are re-compressed. GIF
                    copies come out as PNG.
                  </p>
                )}
              </div>
            </div>
          </div>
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
    </div>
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

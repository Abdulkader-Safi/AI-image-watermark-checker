import { useCallback, useEffect, useRef, useState } from "react"
import type { ChangeEvent, DragEvent } from "react"
import {
  IconAlertTriangle,
  IconDownload,
  IconFileSearch,
  IconInfoCircle,
  IconPhotoUp,
  IconRipple,
  IconRotate,
  IconShieldCheck,
  IconShieldX,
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
    <div className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-8 px-5 py-10 sm:px-8">
      <header className="flex flex-col gap-3">
        <Badge variant="secondary" className="h-auto px-2.5 py-1">
          <IconRipple data-icon="inline-start" />
          Detecter
        </Badge>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Is this image AI-generated?
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Upload a photo or illustration. It stays in your browser while we
            read the watermarks, Content Credentials, and metadata that AI tools
            leave behind.
          </p>
        </div>
      </header>

      {error && (
        <Alert variant="destructive" className="p-4">
          <IconAlertTriangle />
          <AlertTitle>Could not inspect that file</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!result && (
        <>
          <Empty
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            aria-busy={busy}
            className={cn(
              "border border-dashed bg-card py-12 transition-colors",
              dragging && "border-primary bg-muted/50"
            )}
          >
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconPhotoUp />
              </EmptyMedia>
              <EmptyTitle className="text-base">Drop an image here</EmptyTitle>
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
            <Card role="status" aria-live="polite">
              <CardHeader>
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-full max-w-md" />
                <Skeleton className="h-3 w-2/3 max-w-sm" />
              </CardHeader>
            </Card>
          )}
        </>
      )}

      {result && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start">
          <Card className="overflow-hidden">
            <img
              src={result.previewUrl}
              alt={`Preview of ${result.name}`}
              className="max-h-80 w-full bg-muted object-contain"
            />
            <CardFooter className="justify-between gap-3">
              <span className="min-w-0 truncate font-medium" title={result.name}>
                {result.name}
              </span>
              <Badge variant="outline" className="shrink-0">
                {result.report.format} · {formatBytes(result.size)}
              </Badge>
            </CardFooter>
          </Card>

          <div className="flex min-w-0 flex-col gap-6">
            <VerdictAlert report={result.report} />

            <section className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-heading text-base font-semibold">
                  What the file contains
                </h2>
                <span className="text-xs text-muted-foreground">
                  {result.report.findings.length}{" "}
                  {result.report.findings.length === 1 ? "finding" : "findings"}
                </span>
              </div>

              {result.report.findings.length === 0 ? (
                <Empty className="border border-dashed">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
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
                <ul className="flex flex-col gap-3">
                  {result.report.findings.map((finding, index) => (
                    <li key={`${finding.category}-${finding.title}-${index}`}>
                      <FindingCard finding={finding} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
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
                <Button variant="outline" size="sm" onClick={reset}>
                  <IconRotate data-icon="inline-start" />
                  Check another image
                </Button>
              </div>
              {cleanError ? (
                <p className="text-xs text-destructive">{cleanError}</p>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Re-saves the pixels into a new file with no C2PA, EXIF, XMP, or
                  text metadata. Invisible pixel watermarks such as SynthID may
                  survive, and JPEG or WebP copies are re-compressed. GIF copies
                  come out as PNG.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <Alert className="mt-auto p-4">
        <IconInfoCircle />
        <AlertTitle>What this check can and cannot see</AlertTitle>
        <AlertDescription>
          It reads metadata and embedded C2PA Content Credentials (JUMBF) in
          JPEG, PNG, WebP, and GIF files. It does not detect invisible pixel
          watermarks such as Google SynthID and does not verify C2PA signatures.
          A missing watermark is not proof that an image is human-made: most
          platforms strip this data when you download or screenshot an image.
        </AlertDescription>
      </Alert>
    </div>
  )
}

function VerdictAlert({ report }: { report: ScanReport }) {
  const ai = report.verdict === "ai"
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
    <Alert variant={ai ? "destructive" : "default"} className="gap-1 p-4">
      {ai ? <IconShieldX /> : <IconShieldCheck />}
      <AlertTitle className="font-heading text-sm font-semibold">
        {heading}
      </AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

function FindingCard({ finding }: { finding: Finding }) {
  const signal = finding.ai
    ? finding.generated === false
      ? "AI edit signal"
      : "AI signal"
    : "Info"

  return (
    <Card size="sm">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={finding.ai ? "destructive" : "secondary"}>
            {signal}
          </Badge>
          <Badge variant="outline">{finding.category}</Badge>
        </div>
        <CardTitle>{finding.title}</CardTitle>
        <CardDescription>{finding.detail}</CardDescription>
      </CardHeader>
      {finding.evidence && (
        <CardContent>
          <code className="block rounded-md bg-muted px-3 py-2 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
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

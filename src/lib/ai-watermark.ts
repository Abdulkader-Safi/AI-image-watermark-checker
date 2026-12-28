export type ImageFormat = "JPEG" | "PNG" | "WebP" | "GIF"

export type FindingCategory =
  | "C2PA"
  | "XMP"
  | "IPTC"
  | "EXIF"
  | "PNG text"
  | "JPEG comment"
  | "GIF comment"

export type Finding = {
  category: FindingCategory
  title: string
  detail: string
  evidence?: string
  /** True when the finding is evidence that AI was involved. */
  ai: boolean
  /** For AI findings: true = generation, false = AI-assisted editing. */
  generated?: boolean
}

export type ScanReport = {
  format: ImageFormat
  bytes: number
  verdict: "ai" | "none"
  aiGenerated: boolean
  aiEdited: boolean
  hasContentCredentials: boolean
  findings: Finding[]
}

export class UnsupportedImageError extends Error {
  constructor() {
    super("Unsupported file. Upload a JPEG, PNG, WebP, or GIF image.")
    this.name = "UnsupportedImageError"
  }
}

// ---------------------------------------------------------------------------
// Metadata signatures
// ---------------------------------------------------------------------------

const AI_GENERATORS: { name: string; pattern: RegExp }[] = [
  { name: "Midjourney", pattern: /\bmidjourney\b/i },
  { name: "DALL·E", pattern: /\bdall(?:[·\-\s]?e)?\b/i },
  { name: "OpenAI", pattern: /\bopenai\b/i },
  { name: "ChatGPT", pattern: /\bchatgpt\b/i },
  { name: "GPT Image", pattern: /\bgpt-image\b|\bgpt image\b|\bgpt-?4o\b/i },
  { name: "Stable Diffusion", pattern: /\bstable[\s-]?diffusion\b|\bsdxl\b|\bsd3\.5\b/i },
  { name: "Automatic1111", pattern: /\bautomatic1111\b|\ba1111\b/i },
  { name: "ComfyUI", pattern: /\bcomfyui\b/i },
  { name: "InvokeAI", pattern: /\binvokeai\b/i },
  { name: "Fooocus", pattern: /\bfooocus\b/i },
  { name: "Leonardo.Ai", pattern: /\bleonardo\.?ai\b|\bleonardo ai\b/i },
  { name: "Adobe Firefly", pattern: /\bfirefly\b/i },
  { name: "Google Imagen", pattern: /\bimagen\b/i },
  { name: "Nano Banana", pattern: /\bnano banana\b/i },
  { name: "Ideogram", pattern: /\bideogram\b/i },
  { name: "FLUX.1", pattern: /\bflux\.?1\b|\bblack forest labs\b/i },
  { name: "Recraft", pattern: /\brecraft\b/i },
  { name: "Microsoft Designer", pattern: /\bbing image creator\b|\bmicrosoft designer\b/i },
  { name: "Qwen Image / Seedream", pattern: /\bqwen-image\b|\bseedream\b/i },
  { name: "Krea", pattern: /\bkrea\.?ai\b|\bkrea ai\b/i },
  { name: "NightCafe", pattern: /\bnightcafe\b/i },
  { name: "Craiyon", pattern: /\bcraiyon\b/i },
  { name: "Google Gemini", pattern: /\bgemini\b/i },
]

const AI_PHRASE =
  /\b(?:ai[\s-]?generated|generated (?:by|with|using) ai|created (?:by|with|using) ai|made (?:by|with|using) ai|generative ai)\b/i

const STABLE_DIFFUSION_PARAMS =
  /(?:^|\n)\s*(?:steps\s*:|negative prompt\s*:|sampler\s*:|cfg scale\s*:)/i

const COMFY_WORKFLOW = /class_type|ksampler|cliptextencode|comfyui/i

const MAX_TEXT = 512 * 1024
const MAX_C2PA_SCAN = 4 * 1024 * 1024

const textLatin1 = new TextDecoder("latin1")
const textUtf8 = new TextDecoder("utf-8")

// ---------------------------------------------------------------------------
// Small byte helpers
// ---------------------------------------------------------------------------

function matchesAt(bytes: Uint8Array, needle: readonly number[], offset = 0) {
  if (offset + needle.length > bytes.length) return false
  for (let i = 0; i < needle.length; i++) {
    if (bytes[offset + i] !== needle[i]) return false
  }
  return true
}

function matchesText(bytes: Uint8Array, text: string, offset = 0) {
  if (offset + text.length > bytes.length) return false
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false
  }
  return true
}

function containsAsciiCI(bytes: Uint8Array, text: string) {
  const lower = text.toLowerCase()
  outer: for (let i = 0; i + lower.length <= bytes.length; i++) {
    for (let j = 0; j < lower.length; j++) {
      let c = bytes[i + j]
      if (c >= 65 && c <= 90) c += 32
      if (c !== lower.charCodeAt(j)) continue outer
    }
    return true
  }
  return false
}

function ascii(bytes: Uint8Array, start: number, end: number) {
  let out = ""
  const limit = Math.min(end, bytes.length)
  for (let i = start; i < limit; i++) out += String.fromCharCode(bytes[i])
  return out
}

function concatBytes(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

// ---------------------------------------------------------------------------
// Text matching helpers
// ---------------------------------------------------------------------------

function truncate(text: string, max = 180) {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function snippet(text: string, index: number, length: number, pad = 48) {
  const start = Math.max(0, index - pad)
  const end = Math.min(text.length, index + length + pad)
  const flat = text.slice(start, end).replace(/\s+/g, " ").trim()
  return `${start > 0 ? "…" : ""}${flat}${end < text.length ? "…" : ""}`
}

function findGenerator(text: string) {
  for (const generator of AI_GENERATORS) {
    const match = generator.pattern.exec(text)
    if (match) {
      return { name: generator.name, index: match.index, length: match[0].length }
    }
  }
  return undefined
}

function digitalSourceFindings(
  text: string,
  category: FindingCategory
): Finding[] {
  const composite = /compositeWithTrainedAlgorithmicMedia/i.exec(text)
  if (composite) {
    return [
      {
        category,
        ai: true,
        generated: false,
        title: "IPTC label: AI-generated composite",
        detail:
          "The metadata declares the IPTC digital source type compositeWithTrainedAlgorithmicMedia, meaning the image was created or modified with a trained AI model.",
        evidence: snippet(text, composite.index, composite[0].length),
      },
    ]
  }
  const trained = /trainedAlgorithmicMedia/i.exec(text)
  if (trained) {
    return [
      {
        category,
        ai: true,
        generated: true,
        title: "IPTC label: trained algorithmic media",
        detail:
          "The metadata declares the IPTC digital source type trainedAlgorithmicMedia, the label for media generated by a trained AI model.",
        evidence: snippet(text, trained.index, trained[0].length),
      },
    ]
  }
  const enhanced = /algorithmicallyEnhanced/i.exec(text)
  if (enhanced) {
    return [
      {
        category,
        ai: true,
        generated: false,
        title: "IPTC label: algorithmically enhanced",
        detail:
          "The metadata declares the IPTC digital source type algorithmicallyEnhanced, which signals algorithmic or AI-assisted editing.",
        evidence: snippet(text, enhanced.index, enhanced[0].length),
      },
    ]
  }
  return []
}

function phraseFinding(
  text: string,
  category: FindingCategory
): Finding | undefined {
  const match = AI_PHRASE.exec(text)
  if (!match) return undefined
  return {
    category,
    ai: true,
    generated: true,
    title: `AI label found: "${match[0]}"`,
    detail: `The ${category} metadata contains an explicit AI-generation label.`,
    evidence: snippet(text, match.index, match[0].length),
  }
}

// ---------------------------------------------------------------------------
// Collecting findings
// ---------------------------------------------------------------------------

type Collector = {
  findings: Finding[]
  add: (finding: Finding) => void
  c2paChunks: Uint8Array[]
}

function createCollector(): Collector {
  const findings: Finding[] = []
  const seen = new Set<string>()
  return {
    findings,
    c2paChunks: [],
    add(finding) {
      const key = `${finding.category}|${finding.title}|${finding.evidence ?? ""}`
      if (seen.has(key)) return
      seen.add(key)
      findings.push(finding)
    },
  }
}

// ---------------------------------------------------------------------------
// EXIF (TIFF structure)
// ---------------------------------------------------------------------------

const EXIF_TAG_NAMES: Record<number, string> = {
  0x010d: "DocumentName",
  0x010e: "ImageDescription",
  0x010f: "Make",
  0x0110: "Model",
  0x0131: "Software",
  0x013b: "Artist",
  0x013c: "HostComputer",
  0x8298: "Copyright",
}

function tiffStrings(data: Uint8Array) {
  if (data.length < 8) return []
  const little = data[0] === 0x49 && data[1] === 0x49
  const big = data[0] === 0x4d && data[1] === 0x4d
  if (!little && !big) return []

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (view.getUint16(2, little) !== 42) return []
  const ifdOffset = view.getUint32(4, little)
  if (ifdOffset + 2 > data.length) return []

  const count = view.getUint16(ifdOffset, little)
  const out: { tag: number; value: string }[] = []
  for (let i = 0; i < count; i++) {
    const entry = ifdOffset + 2 + i * 12
    if (entry + 12 > data.length) break
    const tag = view.getUint16(entry, little)
    const type = view.getUint16(entry + 2, little)
    const length = view.getUint32(entry + 4, little)
    // 2 = ASCII, 7 = UNDEFINED (UserComment)
    if (type !== 2 && type !== 7) continue
    if (length === 0 || length > 4096) continue
    const valueOffset =
      length <= 4 ? entry + 8 : view.getUint32(entry + 8, little)
    if (valueOffset + length > data.length) continue

    let text = textUtf8.decode(data.subarray(valueOffset, valueOffset + length))
    if (type === 7) text = text.replace(/^(?:ASCII|UNICODE|JIS)\0+/i, "")
    text = text.replace(/\0+/g, "").trim()
    if (text.length > 0) out.push({ tag, value: text })
  }
  return out
}

function inspectExifData(data: Uint8Array, col: Collector) {
  for (const { tag, value } of tiffStrings(data)) {
    const label =
      EXIF_TAG_NAMES[tag] ?? `tag 0x${tag.toString(16).padStart(4, "0")}`

    for (const finding of digitalSourceFindings(value, "EXIF")) {
      col.add(finding)
    }
    const phrase = phraseFinding(value, "EXIF")
    if (phrase) col.add(phrase)

    const generator = findGenerator(value)
    if (generator) {
      col.add({
        category: "EXIF",
        ai: true,
        generated: true,
        title: `${generator.name} named in EXIF ${label}`,
        detail: `The EXIF ${label} field names ${generator.name}, a known AI image generator.`,
        evidence: snippet(value, generator.index, generator.length),
      })
    }
  }
}

// ---------------------------------------------------------------------------
// XMP
// ---------------------------------------------------------------------------

const XMP_TOOL_FIELD =
  /(CreatorTool|Software|Generator|Producer)\s*(?:=\s*["']|>)([^"'<>]+)/gi

function inspectXmp(raw: string, col: Collector) {
  const xml = raw.replace(/\0+$/g, "").trim()
  if (!xml) return

  for (const finding of digitalSourceFindings(xml, "XMP")) col.add(finding)

  const fieldRe = new RegExp(XMP_TOOL_FIELD.source, "gi")
  let match: RegExpExecArray | null
  while ((match = fieldRe.exec(xml))) {
    const field = match[1]
    const value = match[2].trim()
    if (!value) continue

    const generator = findGenerator(value)
    if (generator) {
      col.add({
        category: "XMP",
        ai: true,
        generated: true,
        title: `${generator.name} named in XMP ${field}`,
        detail: `The XMP ${field} field names ${generator.name}, a known AI image generator.`,
        evidence: truncate(value, 160),
      })
    }
    const phrase = phraseFinding(value, "XMP")
    if (phrase) col.add(phrase)
  }
}

// ---------------------------------------------------------------------------
// IPTC / comments
// ---------------------------------------------------------------------------

function inspectIptcBytes(data: Uint8Array, col: Collector) {
  const text = textLatin1.decode(data)
  for (const finding of digitalSourceFindings(text, "IPTC")) col.add(finding)

  const phrase = phraseFinding(text, "IPTC")
  if (phrase) col.add(phrase)

  const generator = findGenerator(text)
  if (generator) {
    col.add({
      category: "IPTC",
      ai: true,
      generated: true,
      title: `${generator.name} named in IPTC metadata`,
      detail: `IPTC/Photoshop metadata in this file names ${generator.name}, a known AI image generator.`,
      evidence: snippet(text, generator.index, generator.length),
    })
  }
}

function inspectComment(
  raw: string,
  category: "JPEG comment" | "GIF comment",
  col: Collector
) {
  const text = raw.replace(/\0+/g, "").trim()
  if (!text) return

  for (const finding of digitalSourceFindings(text, category)) col.add(finding)

  const phrase = phraseFinding(text, category)
  if (phrase) col.add(phrase)

  const generator = findGenerator(text)
  if (generator) {
    col.add({
      category,
      ai: true,
      generated: true,
      title: `${generator.name} named in the ${category}`,
      detail: `The ${category} text names ${generator.name}, a known AI image generator.`,
      evidence: snippet(text, generator.index, generator.length),
    })
  }
}

// ---------------------------------------------------------------------------
// PNG text chunks
// ---------------------------------------------------------------------------

const PNG_TOOL_KEYS = new Set([
  "software",
  "creatortool",
  "generator",
  "tool",
  "app",
  "application",
])

function inspectPngText(key: string, rawValue: string, col: Collector) {
  const text = rawValue.trim()
  if (!text) return
  const cleanKey = key.trim()
  const lowerKey = cleanKey.toLowerCase()

  if (lowerKey === "parameters") {
    const match = STABLE_DIFFUSION_PARAMS.exec(text)
    if (match) {
      col.add({
        category: "PNG text",
        ai: true,
        generated: true,
        title: "Stable Diffusion generation parameters",
        detail:
          'The PNG "parameters" text chunk holds prompt, sampler, step, and seed settings written by Stable Diffusion WebUI (Automatic1111 or a fork).',
        evidence: truncate(text, 180),
      })
      return
    }
  }

  if (
    (lowerKey === "prompt" || lowerKey === "workflow") &&
    COMFY_WORKFLOW.test(text)
  ) {
    col.add({
      category: "PNG text",
      ai: true,
      generated: true,
      title: "ComfyUI workflow metadata",
      detail: `The PNG "${cleanKey}" text chunk contains a ComfyUI node graph, which ComfyUI writes when it generates or edits an image.`,
      evidence: truncate(text, 160),
    })
    return
  }

  for (const finding of digitalSourceFindings(text, "PNG text")) {
    col.add(finding)
  }

  if (PNG_TOOL_KEYS.has(lowerKey)) {
    const generator = findGenerator(text)
    if (generator) {
      col.add({
        category: "PNG text",
        ai: true,
        generated: true,
        title: `${generator.name} named in PNG ${cleanKey} text`,
        detail: `The PNG "${cleanKey}" text chunk names ${generator.name}, a known AI image generator.`,
        evidence: snippet(text, generator.index, generator.length),
      })
    }
  }

  const phrase = phraseFinding(text, "PNG text")
  if (phrase) col.add(phrase)
}

async function inflateBytes(data: Uint8Array): Promise<Uint8Array | undefined> {
  if (typeof DecompressionStream === "undefined") return undefined
  try {
    const copy = new Uint8Array(data)
    const stream = new Blob([copy])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"))
    const buffer = await new Response(stream).arrayBuffer()
    return new Uint8Array(buffer).subarray(0, MAX_TEXT)
  } catch {
    return undefined
  }
}

function textChunkParts(data: Uint8Array) {
  const nul = data.indexOf(0)
  if (nul <= 0) return undefined
  return { key: ascii(data, 0, nul), rest: data.subarray(nul + 1) }
}

async function scanPng(bytes: Uint8Array, col: Collector) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = ascii(bytes, offset + 4, offset + 8)
    const start = offset + 8
    const end = start + length
    if (end + 4 > bytes.length) break
    const data = bytes.subarray(start, end)

    if (type === "caBX") {
      col.c2paChunks.push(data)
    } else if (type === "eXIf") {
      inspectExifData(data, col)
    } else if (type === "tEXt") {
      const parts = textChunkParts(data)
      if (parts) inspectPngText(parts.key, textLatin1.decode(parts.rest), col)
    } else if (type === "zTXt") {
      const parts = textChunkParts(data)
      if (parts && parts.rest[0] === 0) {
        const inflated = await inflateBytes(parts.rest.subarray(1))
        if (inflated) {
          inspectPngText(parts.key, textLatin1.decode(inflated), col)
        }
      }
    } else if (type === "iTXt") {
      const parts = textChunkParts(data)
      if (parts && parts.rest.length >= 2) {
        const compressed = parts.rest[0] === 1
        const rest = parts.rest.subarray(2)
        const langEnd = rest.indexOf(0)
        if (langEnd >= 0) {
          const translatedEnd = rest.indexOf(0, langEnd + 1)
          if (translatedEnd >= 0) {
            const body = rest.subarray(translatedEnd + 1)
            if (compressed) {
              const inflated = await inflateBytes(body)
              if (inflated) {
                inspectPngText(parts.key, textUtf8.decode(inflated), col)
              }
            } else {
              inspectPngText(parts.key, textUtf8.decode(body), col)
            }
          }
        }
      }
    } else if (type === "IEND") {
      break
    }

    offset = end + 4
  }
}

// ---------------------------------------------------------------------------
// JPEG
// ---------------------------------------------------------------------------

function scanJpeg(bytes: Uint8Array, col: Collector) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const app11: Uint8Array[] = []
  let offset = 2

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) break
    while (offset < bytes.length && bytes[offset] === 0xff) offset++
    if (offset >= bytes.length) break
    const marker = bytes[offset]
    offset++
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) break

    const length = view.getUint16(offset, false)
    if (length < 2) break
    const start = offset + 2
    const end = offset + length
    if (end > bytes.length) break
    const data = bytes.subarray(start, end)

    if (marker === 0xe1) {
      if (matchesText(bytes, "Exif\0\0", start)) {
        inspectExifData(bytes.subarray(start + 6, end), col)
      } else if (matchesText(bytes, "http://ns.adobe.com/xap/1.0/\0", start)) {
        inspectXmp(textUtf8.decode(data.subarray(29)), col)
      }
    } else if (marker === 0xeb) {
      // C2PA manifests are carried in APP11 JUMBF segments.
      if (containsAsciiCI(data, "c2pa")) app11.push(data)
    } else if (marker === 0xed) {
      inspectIptcBytes(data, col)
    } else if (marker === 0xfe) {
      inspectComment(textUtf8.decode(data), "JPEG comment", col)
    }

    offset = end
  }

  if (app11.length > 0) col.c2paChunks.push(concatBytes(app11))
}

// ---------------------------------------------------------------------------
// WebP
// ---------------------------------------------------------------------------

function scanWebp(bytes: Uint8Array, col: Collector) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const fourcc = ascii(bytes, offset, offset + 4)
    const size = view.getUint32(offset + 4, true)
    const start = offset + 8
    const end = start + size
    if (end > bytes.length) break
    const data = bytes.subarray(start, end)

    if (fourcc === "EXIF") {
      inspectExifData(
        matchesText(data, "Exif\0\0") ? data.subarray(6) : data,
        col
      )
    } else if (fourcc.trim() === "XMP") {
      inspectXmp(textUtf8.decode(data), col)
    } else if (fourcc === "C2PA") {
      col.c2paChunks.push(data)
    }

    offset = end + (size & 1)
  }
}

// ---------------------------------------------------------------------------
// GIF (comment extensions only)
// ---------------------------------------------------------------------------

function scanGif(bytes: Uint8Array, col: Collector) {
  if (bytes.length < 13) return
  const packed = bytes[10]
  let offset = 13
  if (packed & 0x80) offset += 3 * (1 << ((packed & 0x07) + 1))

  const readSubBlocks = (collect: boolean) => {
    const parts: number[] = []
    while (offset < bytes.length) {
      const size = bytes[offset]
      offset++
      if (size === 0) break
      if (collect) {
        for (let i = 0; i < size && offset + i < bytes.length; i++) {
          parts.push(bytes[offset + i])
        }
      }
      offset += size
    }
    return new Uint8Array(parts)
  }

  while (offset < bytes.length) {
    const introducer = bytes[offset]
    offset++
    if (introducer === 0x3b) break
    if (introducer === 0x21) {
      if (offset >= bytes.length) break
      const label = bytes[offset]
      offset++
      if (label === 0xfe) {
        const comment = readSubBlocks(true)
        inspectComment(textUtf8.decode(comment), "GIF comment", col)
      } else {
        readSubBlocks(false)
      }
    } else if (introducer === 0x2c) {
      if (offset + 9 > bytes.length) break
      const imagePacked = bytes[offset + 8]
      offset += 9
      if (imagePacked & 0x80) offset += 3 * (1 << ((imagePacked & 0x07) + 1))
      offset++ // LZW minimum code size
      readSubBlocks(false)
    } else {
      break
    }
  }
}

// ---------------------------------------------------------------------------
// C2PA (JUMBF strings)
// ---------------------------------------------------------------------------

function extractStrings(bytes: Uint8Array) {
  const out: string[] = []
  let start = -1
  for (let i = 0; i <= bytes.length; i++) {
    const b = i < bytes.length ? bytes[i] : 0
    const printable =
      (b >= 0x20 && b <= 0x7e) || b === 0x0a || b === 0x0d || b === 0x09
    if (printable) {
      if (start < 0) start = i
    } else if (start >= 0) {
      if (i - start >= 4) out.push(ascii(bytes, start, i))
      start = -1
    }
  }
  return out.join("\n")
}

function inspectC2pa(col: Collector) {
  if (col.c2paChunks.length === 0) return
  const combined = concatBytes(col.c2paChunks).subarray(0, MAX_C2PA_SCAN)
  const text = extractStrings(combined)

  let aiFindings = 0
  const add = (finding: Finding) => {
    if (finding.ai) aiFindings++
    col.add(finding)
  }

  for (const finding of digitalSourceFindings(text, "C2PA")) add(finding)

  const generator = findGenerator(text)
  if (generator) {
    add({
      category: "C2PA",
      ai: true,
      generated: true,
      title: `${generator.name} named in the C2PA manifest`,
      detail: `The embedded Content Credentials text names ${generator.name}, a known AI image generator.`,
      evidence: snippet(text, generator.index, generator.length),
    })
  }

  const phrase = phraseFinding(text, "C2PA")
  if (phrase) add(phrase)

  if (aiFindings === 0) {
    col.add({
      category: "C2PA",
      ai: false,
      title: "C2PA Content Credentials present",
      detail:
        "A C2PA manifest is embedded, but no AI generation label or generator name was readable in its text. Provenance metadata alone is not evidence of AI, and the signature was not verified.",
      evidence: truncate(text, 160) || undefined,
    })
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export async function scanImage(
  input: ArrayBuffer | Uint8Array
): Promise<ScanReport> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const col = createCollector()
  let format: ImageFormat

  if (matchesAt(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    format = "PNG"
    await scanPng(bytes, col)
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = "JPEG"
    scanJpeg(bytes, col)
  } else if (matchesText(bytes, "RIFF") && matchesText(bytes, "WEBP", 8)) {
    format = "WebP"
    scanWebp(bytes, col)
  } else if (
    matchesText(bytes, "GIF87a") ||
    matchesText(bytes, "GIF89a")
  ) {
    format = "GIF"
    scanGif(bytes, col)
  } else {
    throw new UnsupportedImageError()
  }

  inspectC2pa(col)

  const findings = [...col.findings].sort(
    (a, b) => Number(b.ai) - Number(a.ai)
  )
  const aiFindings = findings.filter((finding) => finding.ai)

  return {
    format,
    bytes: bytes.byteLength,
    verdict: aiFindings.length > 0 ? "ai" : "none",
    aiGenerated: aiFindings.some((finding) => finding.generated === true),
    aiEdited: aiFindings.some((finding) => finding.generated === false),
    hasContentCredentials: col.c2paChunks.length > 0,
    findings,
  }
}

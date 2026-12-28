import { describe, expect, test } from "bun:test"
import { deflateSync } from "node:zlib"
import { scanImage, UnsupportedImageError } from "../src/lib/ai-watermark"

const encoder = new TextEncoder()

function bytes(...parts: (Uint8Array | readonly number[])[]): Uint8Array {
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
// Fixture builders
// ---------------------------------------------------------------------------

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const length = new Uint8Array(4)
  new DataView(length.buffer).setUint32(0, data.length, false)
  return bytes(length, encoder.encode(type), data, [0, 0, 0, 0])
}

function png(...chunks: Uint8Array[]): Uint8Array {
  return bytes(PNG_SIGNATURE, ...chunks, pngChunk("IEND", new Uint8Array()))
}

function pngText(key: string, value: string): Uint8Array {
  return pngChunk("tEXt", bytes(encoder.encode(key), [0], encoder.encode(value)))
}

function pngZtxt(key: string, value: string): Uint8Array {
  const compressed = new Uint8Array(deflateSync(encoder.encode(value)))
  return pngChunk("zTXt", bytes(encoder.encode(key), [0, 0], compressed))
}

function jpegSegment(marker: number, data: Uint8Array): Uint8Array {
  const length = data.length + 2
  return bytes([0xff, marker, length >> 8, length & 0xff], data)
}

function jpeg(...segments: Uint8Array[]): Uint8Array {
  return bytes([0xff, 0xd8], ...segments, [0xff, 0xd9])
}

function xmpSegment(xml: string): Uint8Array {
  return jpegSegment(
    0xe1,
    bytes(encoder.encode("http://ns.adobe.com/xap/1.0/\0"), encoder.encode(xml))
  )
}

function exifSegment(tiff: Uint8Array): Uint8Array {
  return jpegSegment(0xe1, bytes(encoder.encode("Exif\0\0"), tiff))
}

function exifTiff(fields: { tag: number; value: string }[]): Uint8Array {
  const dataStart = 8 + 2 + fields.length * 12 + 4
  const dataSize = fields.reduce((sum, field) => sum + field.value.length + 1, 0)
  const out = new Uint8Array(dataStart + dataSize)
  const view = new DataView(out.buffer)
  out.set([0x49, 0x49], 0)
  view.setUint16(2, 42, true)
  view.setUint32(4, 8, true)
  view.setUint16(8, fields.length, true)

  let dataOffset = dataStart
  fields.forEach((field, index) => {
    const entry = 10 + index * 12
    view.setUint16(entry, field.tag, true)
    view.setUint16(entry + 2, 2, true)
    view.setUint32(entry + 4, field.value.length + 1, true)
    view.setUint32(entry + 8, dataOffset, true)
    out.set(encoder.encode(`${field.value}\0`), dataOffset)
    dataOffset += field.value.length + 1
  })
  view.setUint32(10 + fields.length * 12, 0, true)
  return out
}

function riffChunk(fourcc: string, data: Uint8Array): Uint8Array {
  const header = new Uint8Array(8)
  header.set(encoder.encode(fourcc), 0)
  new DataView(header.buffer).setUint32(4, data.length, true)
  const pad = data.length % 2 === 1 ? new Uint8Array(1) : new Uint8Array(0)
  return bytes(header, data, pad)
}

function webp(...chunks: Uint8Array[]): Uint8Array {
  const body = bytes(encoder.encode("WEBP"), ...chunks)
  const header = new Uint8Array(8)
  header.set(encoder.encode("RIFF"), 0)
  new DataView(header.buffer).setUint32(4, body.length, true)
  return bytes(header, body)
}

function gifWithComment(comment: string): Uint8Array {
  return bytes(
    encoder.encode("GIF89a"),
    [1, 0, 1, 0, 0, 0, 0],
    [0x21, 0xfe],
    [comment.length],
    encoder.encode(comment),
    [0],
    [0x3b]
  )
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("scanImage", () => {
  test("plain PNG with no metadata has no findings", async () => {
    const report = await scanImage(png())
    expect(report.format).toBe("PNG")
    expect(report.verdict).toBe("none")
    expect(report.findings).toHaveLength(0)
    expect(report.hasContentCredentials).toBe(false)
  })

  test("PNG with Stable Diffusion parameters is flagged as AI-generated", async () => {
    const report = await scanImage(
      png(
        pngText(
          "parameters",
          "a quiet harbour at dawn\nNegative prompt: blurry\nSteps: 28, Sampler: Euler a, CFG scale: 7, Seed: 1234"
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.aiGenerated).toBe(true)
    expect(report.findings.some((f) => f.title === "Stable Diffusion generation parameters")).toBe(true)
  })

  test("zTXt parameters are inflated and detected", async () => {
    const report = await scanImage(
      png(pngZtxt("parameters", "Steps: 20, Sampler: DPM++ 2M, CFG scale: 6"))
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toBe("Stable Diffusion generation parameters")
  })

  test("PNG with ComfyUI workflow metadata is flagged", async () => {
    const report = await scanImage(
      png(
        pngText(
          "prompt",
          '{"3":{"class_type":"KSampler","inputs":{"seed":42}}}'
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toBe("ComfyUI workflow metadata")
  })

  test("PNG Software chunk naming Midjourney is flagged", async () => {
    const report = await scanImage(png(pngText("Software", "Midjourney v7")))
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toContain("Midjourney")
  })

  test("PNG caBX manifest with trainedAlgorithmicMedia is flagged", async () => {
    const report = await scanImage(
      png(
        pngChunk(
          "caBX",
          encoder.encode("jumb jumd c2pa digitalSourceType trainedAlgorithmicMedia")
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.aiGenerated).toBe(true)
    expect(report.hasContentCredentials).toBe(true)
    expect(report.findings[0].category).toBe("C2PA")
  })

  test("C2PA manifest without AI claims is reported as info only", async () => {
    const report = await scanImage(
      png(pngChunk("caBX", encoder.encode("jumb jumd c2pa Adobe Photoshop 25.0")))
    )
    expect(report.verdict).toBe("none")
    expect(report.hasContentCredentials).toBe(true)
    expect(report.findings).toHaveLength(1)
    expect(report.findings[0].ai).toBe(false)
    expect(report.findings[0].title).toBe("C2PA Content Credentials present")
  })

  test("JPEG XMP composite claim is flagged as AI-edited", async () => {
    const report = await scanImage(
      jpeg(
        xmpSegment(
          '<rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia"/>'
        )
      )
    )
    expect(report.format).toBe("JPEG")
    expect(report.verdict).toBe("ai")
    expect(report.aiGenerated).toBe(false)
    expect(report.aiEdited).toBe(true)
  })

  test("JPEG XMP CreatorTool naming Adobe Firefly is flagged", async () => {
    const report = await scanImage(
      jpeg(
        xmpSegment(
          '<rdf:Description xmp:CreatorTool="Adobe Firefly" xmlns:xmp="http://ns.adobe.com/xap/1.0/"/>'
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toContain("Adobe Firefly")
  })

  test("JPEG EXIF Software naming Midjourney is flagged", async () => {
    const report = await scanImage(
      jpeg(exifSegment(exifTiff([{ tag: 0x0131, value: "Midjourney v6.1" }])))
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].category).toBe("EXIF")
    expect(report.findings[0].title).toContain("EXIF Software")
  })

  test("JPEG with an ordinary camera Software field is not flagged", async () => {
    const report = await scanImage(
      jpeg(
        exifSegment(
          exifTiff([
            { tag: 0x010f, value: "Canon" },
            { tag: 0x0110, value: "Canon EOS R6" },
            { tag: 0x0131, value: "Adobe Photoshop Lightroom Classic 13.0" },
          ])
        )
      )
    )
    expect(report.verdict).toBe("none")
    expect(report.findings).toHaveLength(0)
  })

  test("JPEG comment with an explicit AI label is flagged", async () => {
    const report = await scanImage(
      jpeg(jpegSegment(0xfe, encoder.encode("Generated by DALL-E 3")))
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].category).toBe("JPEG comment")
  })

  test("JPEG APP11 C2PA segment naming OpenAI is flagged", async () => {
    const report = await scanImage(
      jpeg(
        jpegSegment(
          0xeb,
          encoder.encode("JP jumb jumd c2pa claim_generator OpenAI")
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.hasContentCredentials).toBe(true)
  })

  test("WebP XMP CreatorTool naming OpenAI is flagged", async () => {
    const report = await scanImage(
      webp(
        riffChunk(
          "XMP ",
          encoder.encode(
            '<rdf:Description xmp:CreatorTool="OpenAI Image API"/>'
          )
        )
      )
    )
    expect(report.format).toBe("WebP")
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toContain("OpenAI")
  })

  test("WebP EXIF Software naming Stable Diffusion is flagged", async () => {
    const report = await scanImage(
      webp(
        riffChunk(
          "EXIF",
          bytes(
            encoder.encode("Exif\0\0"),
            exifTiff([{ tag: 0x0131, value: "Stable Diffusion WebUI" }])
          )
        )
      )
    )
    expect(report.verdict).toBe("ai")
    expect(report.findings[0].title).toContain("Stable Diffusion")
  })

  test("GIF comment with AI label is flagged", async () => {
    const report = await scanImage(gifWithComment("AI-generated image"))
    expect(report.format).toBe("GIF")
    expect(report.verdict).toBe("ai")
  })

  test("non-image bytes throw UnsupportedImageError", async () => {
    await expect(scanImage(encoder.encode("just some text"))).rejects.toBeInstanceOf(
      UnsupportedImageError
    )
  })
})

const ENCODABLE = new Set(["image/png", "image/jpeg", "image/webp"])

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
}

const JPEG_QUALITY = 0.92

// Keeps zip entries from colliding when two uploads share a file name.
export function uniqueName(name: string, used: Set<string>): string {
  const ext = name.match(/\.[^.]+$/)?.[0] ?? ""
  const stem = name.slice(0, name.length - ext.length)
  let candidate = name
  let n = 2
  while (used.has(candidate)) candidate = `${stem}-${n++}${ext}`
  used.add(candidate)
  return candidate
}

// Re-encodes through a canvas so no EXIF, XMP, C2PA, or text chunks survive.
// GIF cannot be encoded by canvas, so it comes out as PNG.
export async function stripMetadata(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  })
  try {
    const canvas = document.createElement("canvas")
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas is not available")
    context.drawImage(bitmap, 0, 0)

    const type = ENCODABLE.has(file.type) ? file.type : "image/png"
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result ? resolve(result) : reject(new Error("Canvas export failed")),
        type,
        JPEG_QUALITY
      )
    })
    const stem = file.name.replace(/\.[^.]+$/, "") || "image"
    return new File([blob], `${stem}-clean.${EXTENSIONS[type]}`, { type })
  } finally {
    bitmap.close()
  }
}

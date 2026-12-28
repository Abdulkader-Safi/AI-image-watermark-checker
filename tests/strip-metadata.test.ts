import { describe, expect, test } from "bun:test"
import { uniqueName } from "../src/lib/strip-metadata"

describe("uniqueName", () => {
  test("keeps the first name and suffixes collisions before the extension", () => {
    const used = new Set<string>()
    expect(uniqueName("photo-clean.png", used)).toBe("photo-clean.png")
    expect(uniqueName("photo-clean.png", used)).toBe("photo-clean-2.png")
    expect(uniqueName("photo-clean.png", used)).toBe("photo-clean-3.png")
    expect(uniqueName("photo-clean.jpg", used)).toBe("photo-clean.jpg")
  })

  test("handles names without an extension", () => {
    const used = new Set<string>()
    expect(uniqueName("image", used)).toBe("image")
    expect(uniqueName("image", used)).toBe("image-2")
  })
})

<p><img src="public/logo.svg" alt="detecter · AI watermark checker" width="304" height="120"></p>

Check whether an image was made with AI by reading the watermarks and metadata AI tools leave inside the file. Everything runs in your browser; no file is uploaded.

Live demo: https://abdulkader-safi.github.io/AI-image-watermark-checker/

## What it checks

- C2PA Content Credentials (JUMBF) in JPEG, PNG, and WebP
- IPTC DigitalSourceType labels such as `trainedAlgorithmicMedia` and `compositeWithTrainedAlgorithmicMedia`
- XMP fields, EXIF software fields, and JPEG/GIF comments
- PNG `tEXt`, `zTXt`, and `iTXt` chunks, including Stable Diffusion parameters and ComfyUI graphs
- WebP EXIF and XMP chunks
- Names of common AI generators (Midjourney, DALL-E, OpenAI, Adobe Firefly, Stable Diffusion, ComfyUI, and others)

It supports JPEG, PNG, WebP, and GIF up to 50 MB each. You can pick, drop, or drag several images at once; dragging files anywhere on the page opens a full-page drop zone, even while results are on screen.

## Strip metadata

After a scan, "Download without metadata" re-encodes the image through a canvas and saves a new file with no C2PA, EXIF, XMP, or text metadata. PNG stays PNG, JPEG stays JPEG, WebP stays WebP, and GIF comes out as PNG. JPEG and WebP are re-compressed at quality 0.92, and colour profiles are dropped. Invisible pixel watermarks such as SynthID may survive. With more than one image checked, "Download all (.zip)" cleans each file, re-scans it, and bundles them into one zip; duplicate names get a numeric suffix.

## What it cannot see

- Invisible pixel watermarks such as Google SynthID
- Whether a C2PA manifest's signature is valid; only its embedded text is read
- Images whose metadata was stripped by a platform, screenshot, or re-save. "No AI watermark found" does not prove an image is human-made.

## Development

```bash
bun install
bun run dev
```

```bash
bun run typecheck
bun run lint
bun run test
bun run build
```

The scanner lives in `src/lib/ai-watermark.ts`, the UI in `src/features/watermark-checker.tsx`, and the tests in `tests/ai-watermark.test.ts`.

## Design

The UI follows the ink and lime style: near-black ink surfaces, one lime accent, square corners, 1px hairlines, no shadows, Schibsted Grotesk for UI text and JetBrains Mono for machine data. Dark is the default; the sun/moon button in the top bar switches to the warm paper light theme.

Brand assets live in `public/`: `logo.svg` (lockup), `favicon.svg` (mark), and `og-image.png` (1200 × 630 social card).

## License

MIT. See [LICENSE](LICENSE).

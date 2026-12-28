# Detecter

Check whether an image was made with AI by reading the watermarks and metadata AI tools leave inside the file. Everything runs in your browser; no file is uploaded.

Live demo: https://abdulkader-safi.github.io/AI-image-watermark-checker/

## What it checks

- C2PA Content Credentials (JUMBF) in JPEG, PNG, and WebP
- IPTC DigitalSourceType labels such as `trainedAlgorithmicMedia` and `compositeWithTrainedAlgorithmicMedia`
- XMP fields, EXIF software fields, and JPEG/GIF comments
- PNG `tEXt`, `zTXt`, and `iTXt` chunks, including Stable Diffusion parameters and ComfyUI graphs
- WebP EXIF and XMP chunks
- Names of common AI generators (Midjourney, DALL-E, OpenAI, Adobe Firefly, Stable Diffusion, ComfyUI, and others)

It supports JPEG, PNG, WebP, and GIF up to 50 MB.

## Strip metadata

After a scan, "Download without metadata" re-encodes the image through a canvas and saves a new file with no C2PA, EXIF, XMP, or text metadata. PNG stays PNG, JPEG stays JPEG, WebP stays WebP, and GIF comes out as PNG. JPEG and WebP are re-compressed at quality 0.92, and colour profiles are dropped. Invisible pixel watermarks such as SynthID may survive.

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

## Deploying to GitHub Pages

1. In the repository, open Settings, then Pages, and set Source to "GitHub Actions".
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds the app and deploys `dist`.

The workflow builds with `BASE_PATH=/<repo>/` (or `/` for a `<user>.github.io` repo) and copies `index.html` to `404.html` so deep links work.

To test a Pages build locally:

```bash
BASE_PATH=/<repo>/ bun run build
bunx vite preview
```

---
trigger: glob
globs:
  - web/src/**
---

# TailAdmin React Frontend Rules

1. Use TailAdmin Tailwind CSS v4 tokens defined in `web/src/index.css` (`brand-*`, `gray-*`, `success-*`, `error-*`, `warning-*`, `blue-light-*`, `shadow-theme-*`).
2. Preserve dark mode support using `dark:` variants and `ThemeContext` (`dark` class and `data-color-scheme` on `documentElement`).
3. Keep Outfit fonts bundled locally via `@fontsource/outfit` and avoid external CDN script or font links so the backend Content Security Policy stays strict.
4. Route all API calls through `web/src/lib/api.ts` so `X-CSRF-Token` and error handling remain consistent.
5. Keep TypeScript strict mode clean (`npm run typecheck` must pass with zero warnings or unused locals).

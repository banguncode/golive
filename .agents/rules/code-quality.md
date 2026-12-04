---
trigger: always_on
---

# Code Quality and Git Rules

1. Do not add verbose or obvious inline comments. Only write concise docstrings for exported Go types, functions, and packages, or brief explanations for non-obvious invariants.
2. Do not use emojis, emoticons, em-dashes, decorative bullets, arrows, or non-ASCII symbols in code, comments, UI copy, commit messages, or documentation.
3. Keep all documentation, API responses, and UI text in clear English.
4. Never include Co-Authored-By or contributor trailers in git commits.
5. Run `gofmt`, `go vet ./...`, `go test ./...`, and `cd web && npm run build` before merging any feature branch into `main`.
6. Commit every verified change and push directly to `origin/main` automatically without asking the user for confirmation.

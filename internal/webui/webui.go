// Package webui embeds the compiled React + Inertia dashboard and root view.
package webui

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"io/fs"
	"strings"
)

//go:embed all:dist
var assets embed.FS

//go:embed views/*.html
var views embed.FS

// FS returns the dashboard static file system rooted at dist, or nil when built
// without the frontend.
func FS() fs.FS {
	sub, err := fs.Sub(assets, "dist")
	if err != nil {
		return nil
	}
	if _, err := fs.Stat(sub, ".vite/manifest.json"); err != nil {
		if _, err2 := fs.Stat(sub, "index.html"); err2 != nil {
			return nil
		}
	}
	return sub
}

// ViewsFS returns the embedded HTML templates for Laravel Go's view/inertia engine.
func ViewsFS() fs.FS {
	sub, err := fs.Sub(views, "views")
	if err != nil {
		return nil
	}
	return sub
}

type manifestEntry struct {
	File    string   `json:"file"`
	CSS     []string `json:"css"`
	IsEntry bool     `json:"isEntry"`
}

// EntryAssets reads the embedded Vite manifest and returns module script URLs,
// stylesheet URLs, and a short content hash for Inertia asset versioning.
func EntryAssets(dist fs.FS) (scripts []string, styles []string, version string) {
	if dist == nil {
		return nil, nil, "dev"
	}
	raw, err := fs.ReadFile(dist, ".vite/manifest.json")
	if err != nil {
		return nil, nil, "dev"
	}
	sum := sha256.Sum256(raw)
	version = hex.EncodeToString(sum[:8])

	var manifest map[string]manifestEntry
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return nil, nil, version
	}
	seenCSS := map[string]bool{}
	for _, entry := range manifest {
		if !entry.IsEntry {
			continue
		}
		if entry.File != "" {
			scripts = append(scripts, "/"+strings.TrimPrefix(entry.File, "/"))
		}
		for _, css := range entry.CSS {
			href := "/" + strings.TrimPrefix(css, "/")
			if !seenCSS[href] {
				seenCSS[href] = true
				styles = append(styles, href)
			}
		}
	}
	return scripts, styles, version
}

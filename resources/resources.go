// Package resources embeds HTML views for Laravel Go and Inertia.
package resources

import (
	"embed"
	"io/fs"
)

//go:embed views/*.html
var viewFS embed.FS

// Views returns the embedded template file system rooted at views/.
func Views() fs.FS {
	sub, err := fs.Sub(viewFS, "views")
	if err != nil {
		return nil
	}
	return sub
}

// Package database embeds SQL schema migrations for GoLive.
package database

import "embed"

// Migrations holds all ordered PostgreSQL migration files.
//
//go:embed migrations/*.sql
var Migrations embed.FS

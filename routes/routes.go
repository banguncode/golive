// Package routes defines HTTP route registrations for GoLive on Laravel Go.
package routes

import (
	lconfig "go.laravel.com/config"
	"go.laravel.com/routing"

	"github.com/banguncode/golive/internal/httpapi"
)

// Web registers all server-rendered Inertia v3 browser routes.
func Web(s *httpapi.Server) func(route *routing.Router, cfg *lconfig.Config) {
	return s.RegisterWebRoutes
}

// API registers all JSON REST and SSE routes mounted under /api.
func API(s *httpapi.Server) func(route *routing.Router, cfg *lconfig.Config) {
	return s.RegisterAPIRoutes
}

// Bare registers static asset and avatar routes without web/API middleware stacks.
func Bare(s *httpapi.Server) func(route *routing.Router, cfg *lconfig.Config) {
	return s.RegisterBareRoutes
}

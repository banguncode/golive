package httpapi

import (
	"net/http"
	"strings"

	"github.com/banguncode/golive/internal/auth"
)

func (s *Server) handleUserList(w http.ResponseWriter, r *http.Request) {
	users, err := s.st.ListUsers(r.Context())
	if err != nil {
		s.serverErr(w, err)
		return
	}
	out := make([]userView, 0, len(users))
	for _, u := range users {
		out = append(out, viewOf(u))
	}
	s.json(w, http.StatusOK, map[string]any{"users": out})
}

func (s *Server) handleUserCreate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if !s.decode(w, r, &in) {
		return
	}
	in.Username = strings.TrimSpace(in.Username)
	if in.Role == "" {
		in.Role = "user"
	}
	if in.Role != "user" && in.Role != "admin" {
		s.fail(w, http.StatusUnprocessableEntity, "role must be user or admin")
		return
	}
	if err := auth.ValidateUsername(in.Username); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if err := auth.ValidatePassword(in.Password); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	u, err := s.st.CreateUser(r.Context(), in.Username, hash, in.Role)
	if err != nil {
		s.fail(w, http.StatusConflict, "username already exists")
		return
	}
	s.audit(r, "admin.user_create", u.Username)
	s.json(w, http.StatusCreated, viewOf(u))
}

func (s *Server) handleUserPatch(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Role   string `json:"role"`
		Status string `json:"status"`
	}
	if !s.decode(w, r, &in) {
		return
	}
	target, err := s.st.UserByID(r.Context(), r.PathValue("id"))
	if err != nil {
		s.fail(w, http.StatusNotFound, "user not found")
		return
	}
	role, status := target.Role, target.Status
	if in.Role != "" {
		role = in.Role
	}
	if in.Status != "" {
		status = in.Status
	}
	if (role != "user" && role != "admin") || (status != "active" && status != "disabled") {
		s.fail(w, http.StatusUnprocessableEntity, "invalid role or status")
		return
	}
	if target.ID == auth.User(r).ID && (role != "admin" || status != "active") {
		s.fail(w, http.StatusConflict, "you cannot demote or disable yourself")
		return
	}
	if err := s.st.SetUserState(r.Context(), target.ID, role, status); err != nil {
		s.serverErr(w, err)
		return
	}
	if status == "disabled" {
		_ = s.st.DeleteUserSessions(r.Context(), target.ID, "")
		s.stopUserStreams(r, target.ID)
	}
	s.audit(r, "admin.user_update", target.Username)
	target.Role, target.Status = role, status
	s.json(w, http.StatusOK, viewOf(target))
}

func (s *Server) handleUserDelete(w http.ResponseWriter, r *http.Request) {
	target, err := s.st.UserByID(r.Context(), r.PathValue("id"))
	if err != nil {
		s.fail(w, http.StatusNotFound, "user not found")
		return
	}
	if target.ID == auth.User(r).ID {
		s.fail(w, http.StatusConflict, "you cannot delete yourself")
		return
	}
	s.stopUserStreams(r, target.ID)
	if err := s.st.DeleteUser(r.Context(), target.ID); err != nil {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "admin.user_delete", target.Username)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) stopUserStreams(r *http.Request, userID string) {
	list, err := s.st.ListStreams(r.Context(), userID, "")
	if err != nil {
		return
	}
	for _, st := range list {
		if s.relay.IsRunning(st.ID) {
			_ = s.relay.Stop(st.ID)
		}
	}
}

func (s *Server) handleAudit(w http.ResponseWriter, r *http.Request) {
	rows, err := s.st.ListAudit(r.Context(), clampInt(r.URL.Query().Get("limit"), 100, 1, 500))
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.json(w, http.StatusOK, map[string]any{"entries": rows})
}

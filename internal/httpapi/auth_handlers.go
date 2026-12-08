package httpapi

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/store"
)

type credentials struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type userView struct {
	*store.User
	AvatarURL string `json:"avatarUrl"`
}

func viewOf(u *store.User) userView {
	v := userView{User: u}
	if u.AvatarPath != "" {
		v.AvatarURL = "/avatars/" + u.AvatarPath
	}
	return v
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	s.json(w, http.StatusOK, map[string]string{"status": "ok", "version": s.version})
}

func (s *Server) handleReady(w http.ResponseWriter, r *http.Request) {
	if err := s.st.Ping(r.Context()); err != nil {
		s.fail(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	s.json(w, http.StatusOK, map[string]string{"status": "ready"})
}

func (s *Server) handleSetupStatus(w http.ResponseWriter, r *http.Request) {
	n, err := s.st.CountUsers(r.Context())
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.json(w, http.StatusOK, map[string]bool{"needsSetup": n == 0})
}

func (s *Server) handleSetup(w http.ResponseWriter, r *http.Request) {
	n, err := s.st.CountUsers(r.Context())
	if err != nil {
		s.serverErr(w, err)
		return
	}
	if n > 0 {
		s.fail(w, http.StatusConflict, "setup already completed")
		return
	}
	var c credentials
	if !s.decode(w, r, &c) {
		return
	}
	c.Username = strings.TrimSpace(c.Username)
	if err := auth.ValidateUsername(c.Username); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if err := auth.ValidatePassword(c.Password); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	hash, err := auth.HashPassword(c.Password)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	u, err := s.st.CreateUser(r.Context(), c.Username, hash, "admin")
	if err != nil {
		s.fail(w, http.StatusConflict, "username already exists")
		return
	}
	csrf, err := s.auth.Login(r.Context(), w, r, u.ID)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.st.Audit(r.Context(), u.ID, "setup.admin_created", u.Username, s.auth.ClientIP(r))
	s.json(w, http.StatusCreated, map[string]any{"user": viewOf(u), "csrfToken": csrf})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	ip := s.auth.ClientIP(r)
	if ok, wait := s.login.Allowed(ip); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
		s.fail(w, http.StatusTooManyRequests, "too many failed attempts, try again later")
		return
	}
	var c credentials
	if !s.decode(w, r, &c) {
		return
	}
	u, err := s.st.UserByUsername(r.Context(), strings.TrimSpace(c.Username))
	valid := false
	if err == nil {
		valid = auth.CheckPassword(u.PasswordHash, c.Password) && u.Status == "active"
	} else {
		auth.BurnPasswordCheck(c.Password)
	}
	if !valid {
		s.login.Fail(ip)
		s.st.Audit(r.Context(), "", "auth.login_failed", c.Username, ip)
		s.fail(w, http.StatusUnauthorized, "invalid username or password")
		return
	}
	s.login.Reset(ip)
	csrf, err := s.auth.Login(r.Context(), w, r, u.ID)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.st.Audit(r.Context(), u.ID, "auth.login", u.Username, ip)
	s.json(w, http.StatusOK, map[string]any{"user": viewOf(u), "csrfToken": csrf})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if sess := auth.Session(r); sess != nil {
		if r.Header.Get(auth.CSRFHeader) != sess.CSRFToken {
			s.fail(w, http.StatusForbidden, "invalid csrf token")
			return
		}
		s.audit(r, "auth.logout", auth.User(r).Username)
	}
	s.auth.Logout(r.Context(), w, r)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	u, sess := auth.User(r), auth.Session(r)
	if u == nil {
		s.fail(w, http.StatusUnauthorized, "authentication required")
		return
	}
	s.json(w, http.StatusOK, map[string]any{"user": viewOf(u), "csrfToken": sess.CSRFToken})
}

func (s *Server) handleProfileUpdate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
	}
	if !s.decode(w, r, &in) {
		return
	}
	in.Username = strings.TrimSpace(in.Username)
	if err := auth.ValidateUsername(in.Username); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	u := auth.User(r)
	if err := s.st.UpdateUsername(r.Context(), u.ID, in.Username); err != nil {
		if err == store.ErrConflict {
			s.fail(w, http.StatusConflict, "username already exists")
			return
		}
		s.serverErr(w, err)
		return
	}
	u.Username = in.Username
	s.json(w, http.StatusOK, map[string]any{"user": viewOf(u)})
}

func (s *Server) handlePasswordChange(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Current string `json:"currentPassword"`
		Next    string `json:"newPassword"`
	}
	if !s.decode(w, r, &in) {
		return
	}
	u := auth.User(r)
	if !auth.CheckPassword(u.PasswordHash, in.Current) {
		s.fail(w, http.StatusForbidden, "current password is incorrect")
		return
	}
	if err := auth.ValidatePassword(in.Next); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	hash, err := auth.HashPassword(in.Next)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	if err := s.st.UpdatePassword(r.Context(), u.ID, hash); err != nil {
		s.serverErr(w, err)
		return
	}
	_ = s.st.DeleteUserSessions(r.Context(), u.ID, auth.CurrentHash(r))
	s.audit(r, "auth.password_changed", u.Username)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

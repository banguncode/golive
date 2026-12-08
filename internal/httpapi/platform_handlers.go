package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/media"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
)

type platformAccountInput struct {
	Platform  string `json:"platform"`
	Label     string `json:"label"`
	RTMPURL   string `json:"rtmpUrl"`
	StreamKey string `json:"streamKey"`
}

func (s *Server) decoratePlatformAccount(a *store.PlatformAccount) *store.PlatformAccount {
	if a.StreamKeyEnc != "" {
		a.HasKey = true
		if k, err := s.box.Open(a.StreamKeyEnc); err == nil {
			a.KeyHint = secret.Mask(k)
		}
	}
	return a
}

func (s *Server) validatePlatformInput(in *platformAccountInput, existingEnc string) (enc string, err error) {
	in.Platform = strings.ToLower(strings.TrimSpace(in.Platform))
	if in.Platform != "tiktok" && in.Platform != "shopee" {
		return "", errors.New("platform must be tiktok or shopee")
	}
	in.Label = strings.TrimSpace(in.Label)
	if in.Label == "" || len(in.Label) > 100 {
		return "", errors.New("label is required and must be at most 100 characters")
	}
	in.RTMPURL = strings.TrimSpace(in.RTMPURL)
	if _, err := media.ParseDestination(in.RTMPURL, "rtmp"); err != nil {
		return "", err
	}
	in.StreamKey = strings.TrimSpace(in.StreamKey)
	if len(in.StreamKey) > 512 {
		return "", errors.New("stream key is too long")
	}
	enc = existingEnc
	if in.StreamKey != "" {
		sealed, err := s.box.Seal(in.StreamKey)
		if err != nil {
			return "", err
		}
		enc = sealed
	}
	if enc == "" {
		return "", errors.New("stream key is required")
	}
	return enc, nil
}

func (s *Server) handlePlatformList(w http.ResponseWriter, r *http.Request) {
	list, err := s.st.ListPlatformAccounts(r.Context(), auth.User(r).ID)
	if err != nil {
		s.fail(w, http.StatusInternalServerError, "failed to list platform accounts")
		return
	}
	out := make([]*store.PlatformAccount, 0, len(list))
	for _, a := range list {
		out = append(out, s.decoratePlatformAccount(a))
	}
	s.json(w, http.StatusOK, map[string]any{"accounts": out})
}

func (s *Server) handlePlatformCreate(w http.ResponseWriter, r *http.Request) {
	var in platformAccountInput
	if !s.decode(w, r, &in) {
		return
	}
	enc, err := s.validatePlatformInput(&in, "")
	if err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	u := auth.User(r)
	a := &store.PlatformAccount{
		UserID:       u.ID,
		Platform:     in.Platform,
		Label:        in.Label,
		RTMPURL:      in.RTMPURL,
		StreamKeyEnc: enc,
	}
	if err := s.st.CreatePlatformAccount(r.Context(), a); err != nil {
		s.fail(w, http.StatusInternalServerError, "failed to save platform account")
		return
	}
	s.st.Audit(r.Context(), u.ID, "platform.create", a.Platform+":"+a.Label, s.auth.ClientIP(r))
	s.json(w, http.StatusCreated, map[string]any{"account": s.decoratePlatformAccount(a)})
}

func (s *Server) handlePlatformUpdate(w http.ResponseWriter, r *http.Request) {
	u := auth.User(r)
	a, err := s.st.GetPlatformAccount(r.Context(), r.PathValue("id"), u.ID)
	if err != nil {
		s.fail(w, http.StatusNotFound, "platform account not found")
		return
	}
	var in platformAccountInput
	if !s.decode(w, r, &in) {
		return
	}
	enc, err := s.validatePlatformInput(&in, a.StreamKeyEnc)
	if err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	a.Platform = in.Platform
	a.Label = in.Label
	a.RTMPURL = in.RTMPURL
	a.StreamKeyEnc = enc
	if err := s.st.UpdatePlatformAccount(r.Context(), a); err != nil {
		s.fail(w, http.StatusInternalServerError, "failed to update platform account")
		return
	}
	s.st.Audit(r.Context(), u.ID, "platform.update", a.Platform+":"+a.Label, s.auth.ClientIP(r))
	s.json(w, http.StatusOK, map[string]any{"account": s.decoratePlatformAccount(a)})
}

func (s *Server) handlePlatformDelete(w http.ResponseWriter, r *http.Request) {
	u := auth.User(r)
	id := r.PathValue("id")
	if err := s.st.DeletePlatformAccount(r.Context(), id, u.ID); err != nil {
		s.fail(w, http.StatusNotFound, "platform account not found")
		return
	}
	s.st.Audit(r.Context(), u.ID, "platform.delete", id, s.auth.ClientIP(r))
	s.json(w, http.StatusOK, map[string]any{"ok": true})
}

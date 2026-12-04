package relay

import "sync"

// Event is a message pushed to connected dashboards.
type Event struct {
	Type     string `json:"type"`
	StreamID string `json:"streamId"`
	UserID   string `json:"-"`
	Data     any    `json:"data"`
}

type subscriber struct {
	userID string
	ch     chan Event
}

// Hub fans events out to subscribers, scoped by owner.
type Hub struct {
	mu   sync.RWMutex
	subs map[*subscriber]struct{}
}

// NewHub creates an empty Hub.
func NewHub() *Hub { return &Hub{subs: map[*subscriber]struct{}{}} }

// Subscribe returns a channel that receives events for userID, and a cancel func.
func (h *Hub) Subscribe(userID string) (<-chan Event, func()) {
	s := &subscriber{userID: userID, ch: make(chan Event, 128)}
	h.mu.Lock()
	h.subs[s] = struct{}{}
	h.mu.Unlock()
	return s.ch, func() {
		h.mu.Lock()
		if _, ok := h.subs[s]; ok {
			delete(h.subs, s)
			close(s.ch)
		}
		h.mu.Unlock()
	}
}

// Publish delivers e to subscribers that own it. Slow consumers drop events.
func (h *Hub) Publish(e Event) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for s := range h.subs {
		if s.userID != e.UserID {
			continue
		}
		select {
		case s.ch <- e:
		default:
		}
	}
}

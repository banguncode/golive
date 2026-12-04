package secret

import "testing"

func TestSealOpen(t *testing.T) {
	b, err := New(make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	enc, err := b.Seal("live_123_abcdef")
	if err != nil {
		t.Fatal(err)
	}
	if enc == "live_123_abcdef" {
		t.Fatal("value was not encrypted")
	}
	got, err := b.Open(enc)
	if err != nil || got != "live_123_abcdef" {
		t.Fatalf("got %q err %v", got, err)
	}
	enc2, _ := b.Seal("live_123_abcdef")
	if enc == enc2 {
		t.Fatal("nonce must differ between seals")
	}
}

func TestOpenTampered(t *testing.T) {
	b, _ := New(make([]byte, 32))
	enc, _ := b.Seal("value")
	if _, err := b.Open(enc[:len(enc)-2] + "AA"); err == nil {
		t.Fatal("tampered ciphertext must fail")
	}
}

func TestNewRejectsShortKey(t *testing.T) {
	if _, err := New([]byte("short")); err == nil {
		t.Fatal("expected error")
	}
}

func TestMask(t *testing.T) {
	if Mask("abcdefgh") != "****efgh" || Mask("ab") != "****" {
		t.Fatal("unexpected mask")
	}
}

// Package platform lists the supported streaming destinations and tuning presets.
package platform

// Preset describes a destination platform.
type Preset struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	IngestURL      string `json:"ingestUrl"`
	OutputProtocol string `json:"outputProtocol"`
	Description    string `json:"description"`
	Editable       bool   `json:"editable"`
}

// Presets is the ordered list of destinations.
var Presets = []Preset{
	{ID: "youtube", Name: "YouTube Live", IngestURL: "rtmp://a.rtmp.youtube.com/live2/", OutputProtocol: "rtmp", Description: "Stream to YouTube Live"},
	{ID: "facebook", Name: "Facebook Live", IngestURL: "rtmps://live-api-s.facebook.com:443/rtmp/", OutputProtocol: "rtmp", Description: "Stream to Facebook Live"},
	{ID: "tiktok", Name: "TikTok Live", IngestURL: "rtmp://live.tiktok.com/live/", OutputProtocol: "rtmp", Description: "Stream to TikTok Live", Editable: true},
	{ID: "shopee", Name: "Shopee Live", IngestURL: "", OutputProtocol: "rtmp", Description: "Stream to Shopee Live", Editable: true},
	{ID: "twitch", Name: "Twitch", IngestURL: "rtmp://live.twitch.tv/app/", OutputProtocol: "rtmp", Description: "Stream to Twitch"},
	{ID: "custom", Name: "Custom", IngestURL: "", OutputProtocol: "rtmp", Description: "Custom RTMP, HLS PUT or SRT endpoint", Editable: true},
}

// ByID returns the preset with the given identifier.
func ByID(id string) (Preset, bool) {
	for _, p := range Presets {
		if p.ID == id {
			return p, true
		}
	}
	return Preset{}, false
}

// Option is a labelled value for form selects.
type Option struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// Options groups every selectable encoder setting for the UI.
type Options struct {
	Platforms   []Preset `json:"platforms"`
	Resolutions []Option `json:"resolutions"`
	Bitrates    []Option `json:"bitrates"`
	FPS         []Option `json:"fps"`
	VideoCodecs []Option `json:"videoCodecs"`
	AudioCodecs []Option `json:"audioCodecs"`
	Presets     []Option `json:"presets"`
}

// Catalog returns the UI option catalog.
func Catalog() Options {
	return Options{
		Platforms: Presets,
		Resolutions: []Option{
			{"Original (copy, no re-encode)", "original"},
			{"1920x1080 (1080p)", "1920x1080"},
			{"1280x720 (720p)", "1280x720"},
			{"854x480 (480p)", "854x480"},
			{"640x360 (360p)", "640x360"},
		},
		Bitrates:    []Option{{"6000k (Very high)", "6000k"}, {"4000k (High)", "4000k"}, {"2500k (Medium)", "2500k"}, {"1500k (Low)", "1500k"}, {"800k (Very low)", "800k"}},
		FPS:         []Option{{"60 fps", "60"}, {"30 fps", "30"}, {"24 fps", "24"}},
		VideoCodecs: []Option{{"H.264 (libx264)", "libx264"}, {"H.264 NVIDIA (h264_nvenc)", "h264_nvenc"}, {"H.264 Intel (h264_qsv)", "h264_qsv"}},
		AudioCodecs: []Option{{"AAC", "aac"}, {"Opus", "libopus"}, {"MP3", "libmp3lame"}},
		Presets:     []Option{{"ultrafast", "ultrafast"}, {"superfast", "superfast"}, {"veryfast", "veryfast"}, {"faster", "faster"}, {"fast", "fast"}, {"medium", "medium"}},
	}
}

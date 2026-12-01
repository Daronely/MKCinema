package mpv

import (
	"embed"
	"encoding/json"
	"os"
	"path/filepath"
	"strconv"
)

// Sharp upscaling in the native player (Windows 1.6.3, Android 1.17.18): the web player's Settings › Playback ›
// Sharp upscaling, done by mpv. The page names a mode, never a filter or a file:
//
//	off    mpv's own scaler (lanczos), as before
//	soft   Natural: light contrast-adaptive sharpening at the film's own size, then mpv upscales
//	crisp  Crisp: stronger sharpening, then a sharper polar scaler (ewa_lanczossharp)
//	anime  Anime: Anime4K line-art restore and neural x2 upscaling, for cartoons and anime
//	vsr    the graphics card's own AI upscaler (NVIDIA RTX Video Super Resolution, Intel VSR) through Direct3D 11's
//	       video processor, by f (1 to 4). Only offered when VSR names the card's maker.
//
// The sharpening shader has a WHEN line, so it only runs when the picture is shown clearly bigger than the file.

//go:embed shaders/*.glsl
var shaderFS embed.FS

// VSR is "nvidia" or "intel" when the PC's main graphics card can do video super resolution ("" = it can't).
var VSR string

var shaderDir string

// WriteShaders puts the sharpening shaders into dir (mpv reads shaders from files). Call once before "upscale".
func WriteShaders(dir string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	ents, _ := shaderFS.ReadDir("shaders")
	for _, e := range ents {
		b, _ := shaderFS.ReadFile("shaders/" + e.Name())
		if err := os.WriteFile(filepath.Join(dir, e.Name()), b, 0o644); err != nil {
			return err
		}
	}
	shaderDir = dir
	return nil
}

// UpReq is what the page sends: {"mode":"crisp"} or {"mode":"vsr","f":2}.
type UpReq struct {
	Mode string  `json:"mode"`
	F    float64 `json:"f"`
}

// 1.6.6 picture enhancement. mpv has one shader list, shared by Sharp upscaling and Vibrance, so every change
// rebuilds the whole list from what the page last asked for: Vibrance first (at the film's own size), then the
// upscaling mode's own shaders.
var upMode, vibe = "off", 0

// Anime upscaling (MIT-licensed Anime4K shaders, see shaders/NOTICE.md): line-art restore, then a x2 neural upscale, then
// a second x2 pass that only runs when the screen is still more than twice the size (its WHEN lines decide).
var animeChain = []string{"Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_M.glsl", "Anime4K_Upscale_CNN_x2_M.glsl",
	"Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_S.glsl"}

func shaderOps() []Op {
	ops := []Op{cmd("change-list", "glsl-shaders", "clr", "")}
	sc := map[string]string{"crisp": "ewa_lanczossharp"}[upMode]
	if sc == "" {
		sc = "lanczos"
	}
	ops = append(ops, set("scale", sc))
	add := func(n string) { ops = append(ops, cmd("change-list", "glsl-shaders", "append", filepath.Join(shaderDir, n))) }
	if vibe > 0 {
		add([]string{"", "mk-vibrance-light.glsl", "mk-vibrance-strong.glsl"}[vibe])
	}
	switch upMode {
	case "soft", "crisp":
		add("mk-sharpen-" + upMode + ".glsl")
	case "anime":
		for _, n := range animeChain {
			add(n)
		}
	case "fsr":
		add("FSR.glsl") // AMD FidelityFX Super Resolution 1 (EASU + RCAS) on the luma plane, up to 2x
	}
	return ops
}

// Upscale returns the mpv steps for one upscaling mode. Every mode first undoes the others.
func Upscale(raw string) ([]Op, error) {
	var r UpReq
	if json.Unmarshal([]byte(raw), &r) != nil {
		r.Mode = raw // a bare mode name works too
	}
	ops := []Op{cmd("vf", "remove", "@mkvsr")}
	switch r.Mode {
	case "off":
		upMode = "off"
		if shaderDir == "" {
			return append(ops, cmd("change-list", "glsl-shaders", "clr", ""), set("scale", "lanczos")), nil
		}
		return append(ops, shaderOps()...), nil
	case "soft", "crisp", "anime", "fsr":
		if shaderDir == "" {
			return nil, ErrBad
		}
		upMode = r.Mode
		return append(ops, shaderOps()...), nil
	case "vsr":
		if VSR != "nvidia" && VSR != "intel" {
			return nil, ErrBad
		}
		v, err := f(strconv.FormatFloat(r.F, 'f', -1, 64), 1, 4)
		if err != nil {
			return nil, err
		}
		// two decimals are plenty; mpv's d3d11vpp takes the factor and the maker's mode
		x, _ := strconv.ParseFloat(v, 64)
		v = strconv.FormatFloat(float64(int(x*100+0.5))/100, 'f', -1, 64)
		upMode = "vsr"
		if shaderDir != "" {
			ops = append(ops, shaderOps()...)
		} else {
			ops = append(ops, cmd("change-list", "glsl-shaders", "clr", ""), set("scale", "lanczos"))
		}
		return append(ops, cmd("vf", "append", "@mkvsr:d3d11vpp=scale="+v+":scaling-mode="+VSR)), nil
	}
	return nil, ErrBad
}

// PicReq is the player's Picture › Enhance: {"deband":true,"vibe":1}. vibe 0 off, 1 light, 2 strong.
type PicReq struct {
	Deband bool `json:"deband"`
	Vibe   int  `json:"vibe"`
}

// PicFx sets debanding (mpv's own) and Vibrance (a shader) together.
func PicFx(raw string) ([]Op, error) {
	var r PicReq
	if json.Unmarshal([]byte(raw), &r) != nil || r.Vibe < 0 || r.Vibe > 2 || shaderDir == "" {
		return nil, ErrBad
	}
	vibe = r.Vibe
	ops := []Op{set("deband", map[bool]string{true: "yes", false: "no"}[r.Deband])}
	if r.Deband { // mpv's defaults are tuned for 8-bit web video; one more pass with a wider reach catches big skies
		ops = append(ops, set("deband-iterations", "2"), set("deband-threshold", "40"), set("deband-range", "16"), set("deband-grain", "24"))
	}
	return append(ops, shaderOps()...), nil
}

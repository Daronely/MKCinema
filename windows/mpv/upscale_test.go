package mpv

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestUpscaleModes(t *testing.T) {
	dir := t.TempDir()
	if err := WriteShaders(dir); err != nil {
		t.Fatal(err)
	}
	for _, m := range []string{"soft", "crisp"} {
		b, err := os.ReadFile(filepath.Join(dir, "mk-sharpen-"+m+".glsl"))
		if err != nil || !strings.Contains(string(b), "//!HOOK MAIN") || !strings.Contains(string(b), "//!WHEN") {
			t.Fatalf("%s shader: %v", m, err)
		}
		ops, err := Translate("upscale", `{"mode":"`+m+`"}`)
		if err != nil {
			t.Fatal(err)
		}
		if ops[0].Args[0] != "vf" || ops[0].Args[1] != "remove" || ops[1].Args[2] != "clr" {
			t.Errorf("%s does not undo the others first: %v", m, ops)
		}
		l := last(ops)
		if l.Args[0] != "change-list" || l.Args[2] != "append" || l.Args[3] != filepath.Join(dir, "mk-sharpen-"+m+".glsl") {
			t.Errorf("%s last %v", m, l)
		}
	}
	if ops, err := Translate("upscale", "off"); err != nil || last(ops).Prop != "scale" || last(ops).Val != "lanczos" {
		t.Errorf("off: %v %v", ops, err)
	}
	VSR = ""
	if _, err := Translate("upscale", `{"mode":"vsr","f":2}`); err == nil {
		t.Error("vsr offered without a card that has it")
	}
	VSR = "nvidia"
	defer func() { VSR = "" }()
	ops, err := Translate("upscale", `{"mode":"vsr","f":1.98765}`)
	if err != nil || strings.Join(last(ops).Args, " ") != "vf append @mkvsr:d3d11vpp=scale=1.99:scaling-mode=nvidia" {
		t.Errorf("vsr: %v %v", ops, err)
	}
	ops, _ = Translate("upscale", `{"mode":"vsr","f":40}`)
	if !strings.Contains(last(ops).Args[2], "scale=4:") {
		t.Errorf("vsr factor not clamped: %v", ops)
	}
	for _, bad := range []string{`{"mode":"x"}`, `{"mode":"../../evil"}`, `lavfi=[x]`, ``} {
		if _, err := Translate("upscale", bad); err == nil {
			t.Errorf("accepted %q", bad)
		}
	}
}

// 1.6.6: Vibrance and Anime share mpv's one shader list with Sharp upscaling; every change rebuilds it in order.
func TestPictureEnhance(t *testing.T) {
	dir := t.TempDir()
	if err := WriteShaders(dir); err != nil {
		t.Fatal(err)
	}
	defer func() { upMode, vibe = "off", 0 }()
	names := func(ops []Op) (out []string) {
		for _, o := range ops {
			if len(o.Args) == 4 && o.Args[0] == "change-list" && o.Args[2] == "append" {
				out = append(out, filepath.Base(o.Args[3]))
			}
		}
		return
	}
	for _, n := range append([]string{"mk-vibrance-light.glsl", "mk-vibrance-strong.glsl"}, animeChain...) {
		if b, err := os.ReadFile(filepath.Join(dir, n)); err != nil || !strings.Contains(string(b), "//!HOOK") {
			t.Fatalf("%s missing: %v", n, err)
		}
	}
	ops, err := Translate("picfx", `{"deband":true,"vibe":1}`)
	if err != nil || ops[0].Prop != "deband" || ops[0].Val != "yes" || strings.Join(names(ops), ",") != "mk-vibrance-light.glsl" {
		t.Fatalf("picfx: %v %v", ops, err)
	}
	ops, _ = Translate("upscale", "crisp")
	if strings.Join(names(ops), ",") != "mk-vibrance-light.glsl,mk-sharpen-crisp.glsl" {
		t.Errorf("crisp keeps vibrance first: %v", names(ops))
	}
	ops, _ = Translate("upscale", `{"mode":"anime"}`)
	if got := names(ops); len(got) != 1+len(animeChain) || got[1] != "Anime4K_Clamp_Highlights.glsl" || got[len(got)-1] != "Anime4K_Upscale_CNN_x2_S.glsl" {
		t.Errorf("anime chain: %v", got)
	}
	ops, _ = Translate("picfx", `{"deband":false,"vibe":0}`)
	if ops[0].Val != "no" || len(names(ops)) != len(animeChain) {
		t.Errorf("vibrance off keeps anime: %v", names(ops))
	}
	ops, err = Translate("upscale", `{"mode":"fsr"}`)
	if err != nil || strings.Join(names(ops), ",") != "FSR.glsl" {
		t.Errorf("fsr: %v %v", names(ops), err)
	}
	if b, err := os.ReadFile(filepath.Join(dir, "FSR.glsl")); err != nil || !strings.Contains(string(b), "EASU") || !strings.Contains(string(b), "RCAS") {
		t.Errorf("FSR.glsl missing: %v", err)
	}
	for _, bad := range []string{`{"vibe":3}`, `{"vibe":-1}`, `x`} {
		if _, err := Translate("picfx", bad); err == nil {
			t.Errorf("picfx accepted %q", bad)
		}
	}
}

func TestSoundEqualizerMotionTone(t *testing.T) {
	ops, err := Translate("aeq", `{"g":[6,4,0,0,0,0,-2,0,0,0]}`)
	if err != nil || len(ops) != 2 || strings.Join(ops[0].Args, " ") != "af remove @mkeq" {
		t.Fatalf("aeq: %v %v", ops, err)
	}
	if a := ops[1].Args[2]; a != "@mkeq:lavfi=[volume=-1.8dB,equalizer=f=31:t=o:w=1:g=6,equalizer=f=62:t=o:w=1:g=4,equalizer=f=2000:t=o:w=1:g=-2,alimiter=limit=0.97]" {
		t.Errorf("aeq filter %s", a)
	}
	if ops, _ := Translate("aeq", `{"g":[0,0,0,0,0,0,0,0,0,0]}`); len(ops) != 1 {
		t.Errorf("flat should only remove: %v", ops)
	}
	if ops, _ := Translate("aeq", `{"g":[99,0,0,0,0,0,0,0,0,0]}`); !strings.Contains(ops[1].Args[2], "g=12,") {
		t.Errorf("not clamped: %v", ops)
	}
	for _, bad := range []string{`{"g":[1,2]}`, `{"g":"x"}`, `lavfi=[x]`} {
		if _, err := Translate("aeq", bad); err == nil {
			t.Errorf("aeq accepted %q", bad)
		}
	}
	ops, _ = Translate("sound", "night")
	if strings.Join(ops[0].Args, " ") != "af remove @mksnd" || !strings.HasPrefix(ops[1].Args[2], "@mksnd:lavfi=[") {
		t.Errorf("sound not labelled: %v", ops)
	}
	if ops, _ := Translate("sound", "off"); len(ops) != 1 {
		t.Errorf("sound off: %v", ops)
	}
	if ops, _ := Translate("motion", "1"); ops[0].Val != "display-resample" || ops[1].Val != "yes" {
		t.Errorf("motion on: %v", ops)
	}
	if ops, _ := Translate("motion", "0"); ops[1].Val != "audio" {
		t.Errorf("motion off: %v", ops)
	}
	if ops, _ := Translate("tmstyle", "bright"); ops[0].Val != "spline" {
		t.Errorf("tmstyle: %v", ops)
	}
	if _, err := Translate("tmstyle", "x"); err == nil {
		t.Error("tmstyle accepted x")
	}
}

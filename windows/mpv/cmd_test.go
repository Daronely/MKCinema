package mpv

import (
	"fmt"
	"strings"
	"testing"
)

func last(ops []Op) Op { return ops[len(ops)-1] }

func TestOpenOnlyWebAddresses(t *testing.T) {
	for _, u := range []string{"file:///C:/Windows/win.ini", "C:\\x.mkv", "edl://a", "smb://pc/x", "https://a.b/x\nfoo", "ytdl://x", "memory://x", ""} {
		if _, err := Open(`{"url":` + quote(u) + `}`); err == nil {
			t.Errorf("accepted %q", u)
		}
	}
	ops, err := Open(`{"url":"https://cdn.example/film.mkv","start":90.5,"alang":"en,eng,<x>","slang":"","headers":{"Referer":"https://r/","User-Agent":"UA","X-Ok":"1","Bad Key":"x","X-Inj":"a\r\nb"}}`)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	var hdrs []string
	for _, o := range ops {
		if o.Prop != "" {
			got[o.Prop] = o.Val
		} else if o.Args[0] == "change-list" && o.Args[2] == "append" {
			hdrs = append(hdrs, o.Args[3])
		}
	}
	if got["start"] != "90.5" || got["alang"] != "en,eng" || got["sid"] != "no" || got["referrer"] != "https://r/" || got["user-agent"] != "UA" {
		t.Errorf("props %v", got)
	}
	if len(hdrs) != 1 || hdrs[0] != "X-Ok: 1" {
		t.Errorf("headers %v", hdrs)
	}
	if l := last(ops); l.Args[0] != "loadfile" || l.Args[1] != "https://cdn.example/film.mkv" {
		t.Errorf("last %v", l)
	}
}

func quote(s string) string {
	return `"` + strings.ReplaceAll(strings.ReplaceAll(s, `\`, `\\`), "\n", `\n`) + `"`
}

func TestSubs(t *testing.T) {
	ops, err := AddSub(`{"text":"1\n00:00:01,000 --> 00:00:02,000\nHi","title":"English · OpenSubtitles","lang":"en"}`)
	if err != nil || !strings.HasPrefix(ops[0].Args[1], "memory://1") || ops[0].Args[4] != "en" {
		t.Fatalf("%v %v", ops, err)
	}
	if _, err := AddSub(`{"url":"file:///etc/passwd"}`); err == nil {
		t.Error("file subtitle accepted")
	}
}

func TestTranslateClampsAndRejects(t *testing.T) {
	cases := map[[2]string]string{
		{"volume", "500"}: "200", {"volume", "-3"}: "0", {"speed", "9"}: "4", {"aid", "2"}: "2", {"sid", "no"}: "no",
		{"subscale", "1.25"}: "1.25", {"aspect", "16:9"}: "16:9", {"zoom", "2"}: "1", {"tonemap", "sdr"}: "no", {"tonemap", "auto"}: "yes",
	}
	for in, want := range cases {
		ops, err := Translate(in[0], in[1])
		if err != nil || ops[0].Val != want {
			t.Errorf("%v → %v %v, want %s", in, ops, err, want)
		}
	}
	for _, in := range [][2]string{{"aid", "1;quit"}, {"seek", "NaN"}, {"aspect", "1:1,vf=x"}, {"sound", "lavfi=[x]"}, {"run", "calc"}, {"subremove", "auto"}, {"eq", "nope"}, {"tonemap", "clip"}} {
		if _, err := Translate(in[0], in[1]); err == nil {
			t.Errorf("accepted %v", in)
		}
	}
	ops, _ := Translate("eq", `{"brightness":150,"contrast":-20,"evil":5}`)
	if len(ops) != 2 || ops[0].Val != "100" || ops[1].Val != "-20" {
		t.Errorf("eq %v", ops)
	}
}

func TestState(t *testing.T) {
	s := NewState()
	g := s.Opened()
	s.Set("time-pos", "12.500000", true)
	s.Set("pause", "no", true)
	s.Set("duration", "", false)
	s.Set("track-list", `[{"id":1,"type":"audio","lang":"eng"}]`, true)
	j := s.Flush(nil)
	for _, w := range []string{`"t":12.5`, `"paused":false`, `"dur":null`, `"lang":"eng"`, `"gen":` + string(rune('0'+g))} {
		if !strings.Contains(j, w) {
			t.Errorf("%s missing %s", j, w)
		}
	}
	if s.Flush(nil) != "" {
		t.Error("second flush not empty")
	}
}

func TestSubStyle(t *testing.T) {
	get := func(ops []Op) map[string]string {
		m := map[string]string{}
		for _, o := range ops {
			m[o.Prop] = o.Val
		}
		return m
	}
	ops, err := Translate("substyle", `{"color":"#ffd84a","bg":"#000000","bga":0,"outline":true,"bold":true,"shadow":"strong","font":"serif"}`)
	m := get(ops)
	if err != nil || m["sub-color"] != "#FFFFD84A" || m["sub-bold"] != "yes" || m["sub-border-style"] != "outline-and-shadow" || m["sub-shadow-offset"] != "2.5" || m["sub-font"] != "Georgia" || m["sub-back-color"] != "" || m["sub-shadow-color"] != "#C0000000" {
		t.Errorf("yellow %v %v", m, err)
	}
	ops = must(Translate("substyle", `{"color":"#ffffff","bg":"#102030","bga":65,"outline":false,"shadow":"soft"}`))
	m = get(must(Translate("substyle", `{"color":"#ffffff","bg":"#102030","bga":65,"outline":false,"shadow":"soft"}`)))
	if m["sub-border-style"] != "background-box" || m["sub-back-color"] != "#A6102030" || m["sub-shadow-color"] != "" || ops2last(ops) || m["sub-shadow-offset"] != "0" || m["sub-outline-size"] != "0.8" {
		t.Errorf("box %v", m)
	}
	m = get(must(Translate("substyle", `{"color":"red;quit","bg":"\n","bga":900,"font":"C:\\x.ttf","shadow":"x"}`)))
	if m["sub-color"] != "#FFFFFFFF" || m["sub-back-color"] != "#FF000000" || m["sub-shadow-color"] != "" || m["sub-font"] != "" || m["sub-outline-size"] != "2.5" {
		t.Errorf("bad input %v", m)
	}
	if _, err := Translate("substyle", "nope"); err == nil {
		t.Error("accepted non-JSON")
	}
}

func must(ops []Op, err error) []Op {
	if err != nil {
		panic(err)
	}
	return ops
}

func ops2last(ops []Op) bool { return ops[len(ops)-1].Prop != "sub-back-color" }

func TestSubDraw(t *testing.T) {
	if o := must(Translate("subdraw", "page")); o[0].Prop != "sub-visibility" || o[0].Val != "no" {
		t.Errorf("page %v", o)
	}
	if o := must(Translate("subdraw", "mpv")); o[0].Val != "yes" {
		t.Errorf("mpv %v", o)
	}
	if _, err := Translate("subdraw", "x"); err == nil {
		t.Error("accepted x")
	}
	s := NewState()
	s.Set("sub-text", "123", true)
	if s.vals["stext"] != "123" {
		t.Errorf("stext %#v", s.vals["stext"])
	}
}

func TestVad(t *testing.T) {
	o := must(Translate("vad", "-32"))
	if len(o) != 2 || strings.Join(o[0].Args, " ") != "af remove @mkvad" || strings.Join(o[1].Args, " ") != "af append @mkvad:lavfi=[silencedetect=n=-32dB:d=0.25:mono=1]" {
		t.Errorf("on %v", o)
	}
	if o := must(Translate("vad", "-500")); !strings.Contains(o[1].Args[2], "n=-60dB") {
		t.Errorf("clamp %v", o)
	}
	if o := must(Translate("vad", "0")); len(o) != 1 || o[0].Args[1] != "remove" {
		t.Errorf("off %v", o)
	}
	for _, bad := range []string{"x", "-32dB,anullsink", ""} {
		if _, err := Translate("vad", bad); err == nil {
			t.Errorf("accepted %q", bad)
		}
	}
	s := NewState()
	s.Set("af-metadata/mkvad", `{"lavfi.silence_start.3":"12.5"}`, true)
	if m, ok := s.vals["vad"].(map[string]any); !ok || m["lavfi.silence_start.3"] != "12.5" {
		t.Errorf("vad %#v", s.vals["vad"])
	}
}

func TestSoundHeadphones(t *testing.T) {
	o := must(Translate("sound", "headphones"))
	if s := fmt.Sprint(o); len(o) != 2 || !strings.Contains(s, "crossfeed") || !strings.Contains(s, "channel_layouts=stereo") {
		t.Errorf("headphones %v", o)
	}
}

func TestSpdif(t *testing.T) {
	cases := map[string]string{"": "", "TrueHD, ac3 ,bogus": "ac3,truehd", "dts-hd,dts,eac3": "eac3,dts,dts-hd", "ac3;rm -rf": ""}
	for in, want := range cases {
		if got := Spdif(in); got != want {
			t.Errorf("Spdif(%q) = %q, want %q", in, got, want)
		}
	}
	ops, err := Open(`{"url":"https://cdn.example/film.mkv","spdif":"eac3,truehd"}`)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, o := range ops {
		if o.Prop == "audio-spdif" {
			found = o.Val == "eac3,truehd"
		}
	}
	if !found {
		t.Errorf("open did not set audio-spdif: %v", ops)
	}
	if ops, err := Translate("spdif", "dts"); err != nil || len(ops) != 1 || ops[0].Val != "dts" {
		t.Errorf("spdif command %v %v", ops, err)
	}
}

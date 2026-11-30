// MKCinema Vibrance (strong), the native players' twin of the web player's Vibrance. Dull colours are lifted more than
// colours that are already rich, skin tones are protected, and brightness is kept, so faces never turn orange.
// SDR films only: the page never asks for it on HDR or Dolby Vision films.

//!HOOK MAIN
//!BIND HOOKED
//!DESC MKCinema vibrance (strong)

vec4 hook() {
    float k = 0.45;
    vec4 c = HOOKED_texOff(vec2(0.0, 0.0));
    vec3 p = clamp(c.rgb, 0.0, 1.0);
    float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
    float mx = max(p.r, max(p.g, p.b)), mn = min(p.r, min(p.g, p.b));
    float sat = mx - mn;
    // skin tones: red highest, then green, then blue, with a hue between orange and yellow-orange
    float h = (p.g - p.b) / max(sat, 1e-4);
    float skin = step(p.b, p.g) * step(p.g, p.r) * smoothstep(0.1, 0.3, h) * smoothstep(0.8, 0.5, h);
    float amt = k * (1.0 - sat) * (1.0 - 0.75 * skin);
    vec3 o = mix(vec3(l), p, 1.0 + amt);
    return vec4(clamp(o, 0.0, 1.0), c.a);
}

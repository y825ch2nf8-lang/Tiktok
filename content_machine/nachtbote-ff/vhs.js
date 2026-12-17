// Camcorder/Handy-Nachtaufnahme (vertikal 9:16) – nach dem VHS-Pass der Lemo-Opuscar-Stilbibliothek (Liminal Found Footage),
// angepasst: volle Breite statt 4:3-Pillarbox, Türspion-Fischauge (peep), Wärmebild-Palette (thermal).
export const VHS = {
  uniforms: {
    tDiffuse: { value: null }, tOSD: { value: null },
    res: { value: [1080, 1920] }, src: { value: [540, 960] },
    frame: { value: 0 }, tint: { value: [1, 1, 1] }, expo: { value: 1 }, gain: { value: 0.04 },
    sharp: { value: 0.8 }, lumaW: { value: 1.2 }, chromaW: { value: 4.0 }, chromaShift: { value: 1.4 }, sat: { value: 0.9 },
    jitter: { value: 0.3 }, track: { value: 0 }, roll: { value: 0 }, barrel: { value: 0.05 }, vig: { value: 0.45 },
    black: { value: 0.04 }, dropout: { value: 1 }, off: { value: 0 }, smear: { value: 0.35 },
    peep: { value: 1 }, peepR: { value: 0.27 }, peepY: { value: 0.47 }, fish: { value: 1.1 }, thermal: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `
precision highp float;
uniform sampler2D tDiffuse, tOSD; uniform vec2 res, src; uniform vec3 tint;
uniform float frame, expo, gain, sharp, lumaW, chromaW, chromaShift, sat, jitter, track, roll, barrel, vig, black, dropout, off, smear;
uniform float peep, peepR, peepY, fish, thermal;
varying vec2 vUv;
float h1(float n){ return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h1(i), h1(i+1.), f); }
const mat3 toYIQ = mat3(.299, .596, .211, .587, -.274, -.523, .114, -.322, .312);
const mat3 toRGB = mat3(1., 1., 1., .956, -.272, -1.106, .621, -.647, 1.703);
float AR(){ return res.x / res.y; }
// Eisen-Palette einer Wärmebildkamera: schwarz → tiefblau → violett → magenta → orange → gelb → weiß
vec3 iron(float h){
  h = clamp(h, 0., 1.);
  vec3 c0 = vec3(.0,.0,.02), c1 = vec3(.08,.02,.32), c2 = vec3(.42,.02,.55), c3 = vec3(.82,.12,.38), c4 = vec3(.98,.45,.05), c5 = vec3(1.,.83,.2), c6 = vec3(1.,1.,.9);
  if (h < .15) return mix(c0, c1, h / .15);
  if (h < .32) return mix(c1, c2, (h - .15) / .17);
  if (h < .5)  return mix(c2, c3, (h - .32) / .18);
  if (h < .68) return mix(c3, c4, (h - .5) / .18);
  if (h < .85) return mix(c4, c5, (h - .68) / .17);
  return mix(c5, c6, (h - .85) / .15);
}
vec2 lens(vec2 q){
  vec2 p = (q - .5) * vec2(AR(), 1.);
  float r2 = dot(p, p);
  p *= 1. + barrel * r2 * 4.;
  return p / vec2(AR(), 1.) + .5;
}
// Bild (durch das Objektiv bzw. den Türspion) + OSD (elektronisch, nicht durch die Linse)
vec3 sig(vec2 q){
  vec2 ql = lens(q);
  vec3 c;
  if (peep > .5) {
    vec2 pc = vec2(.5, peepY);
    vec2 p = (ql - pc) * vec2(AR(), 1.);
    float r = length(p) / peepR;                       // 0 Mitte, 1 Rand des Türspions
    float rr = r * (1. + fish * .55 * r * r) * .62;    // Fischauge: Rand stark gestaucht
    // Fischauge als Abbildung von der Spion-Scheibe auf das ganze gerenderte Bild
    vec2 dir = p / max(length(p), 1e-5);
    float rad = rr;                                    // Radius im gerenderten Bild (0..~.9)
    vec2 sp = .5 + dir * rad * vec2(.5, .5 * AR());
    c = texture2D(tDiffuse, sp).rgb;
    // Farbsaum am Linsenrand
    float ca = smoothstep(.6, 1., r) * .012;
    c.r = texture2D(tDiffuse, .5 + dir * rad * (1. + ca) * vec2(.5, .5 * AR())).r;
    c.b = texture2D(tDiffuse, .5 + dir * rad * (1. - ca) * vec2(.5, .5 * AR())).b;
    if (thermal > .5) c = iron(pow(dot(c, vec3(.299, .587, .114)), 1.4));
    float edge = smoothstep(1.0, .93, r);
    c *= mix(.25, 1., smoothstep(1.0, .7, r)) ;
    vec3 door = vec3(.018, .013, .01) * (1. + .5 * smoothstep(1.25, 1.0, r));   // Innenseite der Tür um den Spion
    c = mix(door, c, edge);
    // heller Messingring
    c += vec3(.09, .07, .04) * smoothstep(.06, 0., abs(r - 1.03)) ;
  } else {
    c = texture2D(tDiffuse, ql).rgb;
    if (thermal > .5) c = iron(pow(dot(c, vec3(.299, .587, .114)), 1.4));
  }
  if (ql.x < 0. || ql.x > 1. || ql.y < 0. || ql.y > 1.) c = vec3(0.);
  vec4 o = texture2D(tOSD, q);
  return mix(c, o.rgb, o.a);
}
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = fc / res;
  float F = floor(frame);
  uv.y = fract(uv.y + roll);
  float line = floor((1. - uv.y) * src.y);
  float dx = 1. / src.x;
  float off1 = (h1(line * .37 + F * 1.13) - .5) * jitter * dx;
  off1 += (vn1(line * .012 + F * .7) - .5) * jitter * .8 * dx;
  float hsw = smoothstep(src.y - 10., src.y - 3., line);
  off1 += hsw * (.012 + .025 * h1(line + F * 3.1));
  float band = 0.;
  if (track > 0.) {
    float by = fract(h1(F * .31) * .6 + F * .037);
    band = smoothstep(.09 * track + .02, 0., abs(uv.y - by));
    off1 += (h1(line * .13 + F * 7.1) - .5) * .05 * track * (1. + band * 4.);
    off1 += band * track * .06 * sin(F * 2.3 + line * .02);
    uv.y += (h1(F * 1.9) - .5) * .02 * track;
  }
  vec2 q = vec2(uv.x + off1, uv.y);
  float Y = 0., Yw = 0., ws = 0., wws = 0.;
  for (int i = -3; i <= 3; i++) { float fi = float(i); float w = exp(-fi * fi / (2. * lumaW * lumaW)); Y += dot(sig(q + vec2(fi * dx, 0.)), vec3(.299, .587, .114)) * w; ws += w; }
  for (int i = -4; i <= 4; i++) { float fi = float(i) * 1.8; float w = exp(-fi * fi / (2. * 12.)); Yw += dot(sig(q + vec2(fi * dx, 0.)), vec3(.299, .587, .114)) * w; wws += w; }
  Y /= ws; Yw /= wws;
  Y = Y + sharp * (Y - Yw);
  vec2 IQ = vec2(0.); float cw = 0.;
  for (int i = -5; i <= 5; i++) { float fi = float(i) * chromaW * .4; float w = exp(-float(i * i) / 12.); IQ += (toYIQ * sig(q + vec2((fi - chromaShift) * dx, 0.))).yz * w; cw += w; }
  IQ /= cw;
  float tail = 0.;
  for (int i = 1; i <= 6; i++) { float yy = dot(sig(q - vec2(float(i) * 2.5 * dx, 0.)), vec3(.299, .587, .114)); tail += max(yy - .82, 0.) * (1. - float(i) / 7.); }
  Y += tail * smear;
  float px = floor(uv.x * src.x / 1.5);
  float nY = (h2(vec2(px, line) + F * 7.3) - .5) + (h2(vec2(floor(px / 3.), line) + F * 3.1) - .5) * .6;
  Y += nY * gain * (1.3 - Y * .8);
  IQ += (vec2(vn1(uv.x * 38. + line * 3.1 + F * 17.), vn1(uv.x * 31. + line * 1.7 + F * 11.)) - .5) * gain * .5;
  IQ *= sat;
  vec3 c = toRGB * vec3(Y, IQ);
  if (track > 0.) { float sn = h2(vec2(floor(fc.x / 3.), line) + F * 31.); c = mix(c, vec3(sn), band * .8 * track); c = mix(c, vec3(dot(c, vec3(.33))), band * track); }
  if (hsw > 0.) c = mix(c, vec3(h2(vec2(px, line + F))), hsw * .35);
  if (dropout > 0.) for (int k = 0; k < 3; k++) {
    float fk = float(k); float hk = h1(F * 3.7 + fk * 11.3);
    if (hk > .55) continue;
    float dl = floor(h1(F * 1.3 + fk * 5.1) * src.y), dxs = h1(F * 2.9 + fk * 7.7), dlen = .02 + .1 * h1(F * 4.1 + fk);
    if (abs(line - dl) < .6 && uv.x > dxs && uv.x < dxs + dlen) c = mix(c, vec3(.95), dropout * (1. - (uv.x - dxs) / dlen));
  }
  c *= tint * expo;
  c = c * (1. - black) + black;
  c = mix(c, (1. - exp(-c * 1.6)) / (1. - exp(-1.6)), smoothstep(.55, 1.2, c));
  vec2 d = (uv - .5) * vec2(AR() * 1.6, 1.); c *= 1. - vig * smoothstep(.25, .8, length(d));
  c = mix(c, vec3(0.), off);
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`,
};

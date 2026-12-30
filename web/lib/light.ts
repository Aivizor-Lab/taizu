// The light behind TAIZU, drawn on one canvas for the whole site.
// Home page: the glasses are real glass. Words drift past out of focus and turn sharp inside the lenses.
// In the app the same glasses are huge: only their glowing rims rise from the bottom of the screen.
// It draws while something moves and then stops, so a resting page costs nothing.
import { markShape, type Sound } from "./line";

export type Section = "chat" | "code" | "image";
export type Scene = {
  /** Where the glasses stand on the home page. Null: the large rims. */
  hero: DOMRect | null;
  /** The middle of the chat bar: the large glasses rest their bridge there. */
  seat: { x: number; y: number } | null;
  section: Section;
  /** 0 to 1: how quiet the light is. Text sits on it in a chat. */
  calm: number;
  /** TAIZU is working: light runs along the rims. */
  busy: boolean;
  /** While someone speaks, the rims glow with the voice. */
  sound: (() => Sound) | null;
};

type RGB = [number, number, number];
const COLORS: Record<Section, { warm: RGB; cool: RGB; line: RGB }> = {
  chat: { warm: [1, 0.27, 0.15], cool: [0.13, 0.4, 1], line: [1, 0.2, 0.29] },
  code: { warm: [0.05, 0.72, 0.62], cool: [0.12, 0.42, 1], line: [0.12, 0.76, 0.8] },
  image: { warm: [1, 0.42, 0.16], cool: [0.5, 0.3, 1], line: [1, 0.32, 0.56] },
};
const WORDS = ["ask", "write", "code", "paint", "search", "learn", "plan"];
const STRIP_W = 4096, STRIP_H = 256;

const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 R;uniform float P,T,G,L,A,B,H,V;uniform vec3 M,W,C,F,E;uniform vec4 X;uniform sampler2D S,Q;out vec4 o;
// The mark: signed distance (inside is negative), outward normal, and the place along the line as an angle.
void mark(vec2 q,out float d,out vec2 n,out vec2 s){
  vec2 lim=vec2(102.6,50.6),c=clamp(q,-lim,lim),u=c/vec2(208.,104.)+.5;
  vec3 a=texture(S,vec2(u.x,u.y*.5)).xyz;s=texture(S,vec2(u.x,u.y*.5+.5)).xy;
  vec2 far=q-c;d=a.x+length(far);n=normalize(a.yz+far*.2+1e-5);
}
vec3 field(vec2 p){
  vec2 z=R/P;vec2 a=vec2((p.x-.5*z.x)/z.y,p.y/z.y-.5);float w=z.x/z.y*.5,tall=smoothstep(.62,.36,w);
  vec2 q=a+.13*vec2(sin(a.y*3.1+T*.13),cos(a.x*2.6-T*.11))+.06*vec2(sin(a.y*6.7-T*.19+1.3),cos(a.x*5.3+T*.16));
  vec2 u=(q-vec2(-w*mix(.78,1.,tall),mix(.56,.5,tall)))*mix(vec2(1.2,1.8),vec2(1.9,1.9),tall);
  vec2 v=(q-vec2(w*mix(.86,1.05,tall),mix(.4,-.34,tall)))*mix(vec2(1.2,1.45),vec2(1.8,1.75),tall);
  float silk=.72+.28*sin(q.x*6.+2.6*sin(q.y*4.2+T*.17)+T*.12);
  float f=exp(-dot(u,u)*1.6)*silk,g=exp(-dot(v,v)*1.6)*(1.28-silk*.4);
  g*=1.-.7*smoothstep(.1,.55,f);
  float k=(1.-.6*A)*mix(1.,.74,B);
  vec3 dark=vec3(.024,.026,.038)+(W*f*.66+C*g*.6)*k;
  vec3 day=vec3(.968,.97,.982)-((1.-W)*f*.42+(1.-C)*g*.36)*k*vec3(.8,.85,.7);
  return mix(dark,day,L);
}
float word(vec2 p,float l){vec2 u=vec2((p.x+X.x)/(X.y*${(STRIP_W / STRIP_H).toFixed(1)}),(p.y-X.w)/X.y+.5);return u.y<0.||u.y>1.?0.:textureLod(Q,u,l).r;}
float haze(vec2 p){float s=0.;for(int i=0;i<9;i++){float a=float(i)*2.4,r=sqrt(float(i)/9.)*X.y*.085;s+=word(p+r*vec2(cos(a),sin(a)),4.);}return s/9.;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/P,q=(p-M.xy)/M.z,n,s;float d;mark(q,d,n,s);
  float px=1./(M.z*P);vec3 ink=mix(vec3(1.),vec3(.07,.07,.1),L);
  vec3 col=field(p);
  if(X.z>.001&&abs(p.y-X.w)<X.y*.62)col=mix(col,ink,haze(p)*X.z*mix(.2,.17,L));
  if(H>0.){vec2 g=abs(fract(p/30.)-.5)*30.;float l=smoothstep(14.4,15.,max(g.x,g.y));col=mix(col,ink,l*.045*H*smoothstep(1.,.2,length((p-.5*R/P)/(R/P))*1.7));}
  float inside=smoothstep(px,-px,d)*G;
  if(inside>0.){
    // Looking through glass: bent most at the edge, and each colour bends by a different amount.
    float k=clamp(1.+d/13.,0.,1.),b=k*k*(3.-2.*k);b*=b;
    vec2 c=vec2(38.4*(2.*smoothstep(-16.,16.,q.x)-1.),0.),z=(c-q)*.13;
    vec3 sum=vec3(0.),w=vec3(0.);
    for(int i=0;i<13;i++){
      float t=float(i)/12.;vec3 m=vec3(max(0.,1.-2.*t),1.-abs(2.*t-1.),max(0.,2.*t-1.));
      vec2 at=p+(z*(.8+.4*t)-n*b*(7.+17.*t))*M.z;
      sum+=m*word(at,0.);w+=m;
    }
    vec3 ww=sum/w*X.z;
    vec3 through=field(p+(z-n*b*22.)*M.z);
    through=mix(through*1.32+vec3(.012,.014,.022),through*1.012,L);
    through=mix(through,ink,ww*.96);
    float up=max(0.,dot(n,normalize(vec2(-.55,-.83)))),dn=max(0.,dot(n,normalize(vec2(.6,.8))));
    float rim=exp(d/2.2),lip=exp(-pow((d+5.6)/1.5,2.));
    vec3 shine=vec3(1.)*(lip*(.5*up*up+.16*dn)+rim*.12)+C*rim*dn*.6+W*rim*up*.32;
    through+=shine*mix(.75,.5,L);
    through*=1.-.2*exp(d/6.)*mix(.4,.25,L);
    col=mix(col,through,inside);
  }
  // The frame: a tube of coloured light around the glass.
  float a=atan(s.y,s.x)/6.2831853;a=a<0.?a+1.:a;
  float on=smoothstep(0.,.03,E.z*.6-min(a,1.-a));
  float run=fract(E.y-a),run2=fract(E.y+.5-a);
  float light=(exp(-run*15.)*smoothstep(0.,.012,run)+exp(-run2*15.)*smoothstep(0.,.012,run2))*E.x;
  float soft=(exp(-pow(min(run,1.-run)*9.,2.))+exp(-pow(min(run2,1.-run2)*9.,2.)))*E.x;
  if(G>0.){
    float r=2.9,x=clamp(d/r,-1.,1.),z=sqrt(1.-x*x),body=smoothstep(px,-px,abs(d)-r)*on*G;
    vec3 N=vec3(n*x,z);float gl=pow(max(0.,dot(N,normalize(vec3(-.42,-.62,.66)))),26.);
    float out1=max(0.,abs(d)-r);
    float glow=(exp(-out1/3.4)*.5+exp(-out1/13.)*.3)*on*G*(1.+soft*.9);
    col=mix(col+F*glow*mix(1.,0.,L),mix(col,F,glow*.42),L);
    vec3 tube=F*(.62+.5*z)+vec3(1.,.86,.8)*gl*.75+vec3(1.)*light*.9*z;
    col=mix(col,tube,body);
  }
  if(G<1.){
    // The large rims: a thin line, warm light outside it and cool light inside.
    float top=smoothstep(-.25,.95,-n.y),side=smoothstep(-26.,26.,q.x),v=(1.-G)*B*(1.-.6*A)*(1.+V*1.5);
    vec3 warm=mix(W,mix(W,vec3(1.,.7,.3),.45),side),cool=mix(C,mix(C,vec3(.3,.85,1.),.5),1.-side);
    float th=max(.16,px*1.1),line=exp(-pow(d/th,2.))*top;
    float outg=d>0.?exp(-d/(2.4+V*3.))*.5+exp(-d/(11.+V*9.))*.34:exp(d/.7)*.5;
    float ing=d<0.?exp(d/2.8)*.6+exp(d/11.)*.42:exp(-d/.5)*.5;
    float lift=.12+.88*top;
    vec3 add=(warm*outg+cool*ing)*lift*.62+vec3(1.)*line*.7+vec3(1.)*light*exp(-abs(d)/.5)*.9+vec3(1.)*soft*exp(-abs(d)/4.)*.2;
    vec3 dark=col+add*v;
    vec3 day=col-((1.-warm)*outg*.34+(1.-cool)*ing*.36)*lift*v+vec3(1.)*line*.5*v;
    col=mix(dark,day,L);
  }
  // A grain finer than the eye sees: it keeps soft light from breaking into bands.
  float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  o=vec4(col+(g-.5)/170.,1.);
}`;

const ease = (now: number, goal: number, dt: number, speed: number) => (Math.abs(goal - now) < 0.0015 ? goal : now + (goal - now) * (1 - Math.exp(-dt * speed)));

export class Light {
  private gl: WebGL2RenderingContext;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private scene: Scene = { hero: null, seat: null, section: "chat", calm: 0, busy: false, sound: null };
  private now = { cx: 0, cy: 0, k: 1, glass: 0, words: 0, calm: 0, rims: 0, busy: 0, voice: 0, day: 0, grid: 0, draw: 0, warm: [0, 0, 0] as number[], cool: [0, 0, 0] as number[], line: [0, 0, 0] as number[] };
  private ready = false;
  private time = Math.random() * 40;
  private head = 0;
  private drift = 0;
  private last = 0;
  private raf = 0;
  private scale = 1;
  private slow = 0;
  private fly = 0; // 1 while the glasses fly towards the visitor
  private born = 0;
  private touched = 0; // when someone last moved: the home page rests after a minute alone
  private look = { x: 0, y: 0 }; // the glasses lean towards the pointer, -1 to 1
  private calmly = matchMedia("(prefers-reduced-motion: reduce)");
  private drop: (() => void)[] = [];

  static start(canvas: HTMLCanvasElement): Light | null {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return null;
    try { return new Light(canvas, gl); } catch { return null; }
  }

  private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.gl = gl;
    const program = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && process.env.NODE_ENV !== "production") console.warn(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("shader");
    gl.useProgram(program);
    for (const u of ["R", "P", "T", "G", "L", "A", "B", "H", "V", "M", "W", "C", "F", "E", "X", "S", "Q"]) this.at[u] = gl.getUniformLocation(program, u);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(program, "a"));
    gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
    this.shapeTexture();
    this.wordTexture();
    gl.uniform1i(this.at.S, 0);
    gl.uniform1i(this.at.Q, 1);

    const size = new ResizeObserver(() => this.wake());
    size.observe(canvas);
    const theme = new MutationObserver(() => this.wake());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const vis = () => (document.hidden ? this.sleep() : this.wake());
    const here = (e?: Event) => {
      this.touched = performance.now();
      if (e instanceof PointerEvent && e.pointerType === "mouse") this.look = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 };
      if (this.scene.hero) this.wake();
    };
    here();
    for (const e of ["pointermove", "pointerdown", "keydown", "focus"]) window.addEventListener(e, here, { passive: true });
    const lost = (e: Event) => { e.preventDefault(); this.stop(); delete document.documentElement.dataset.light; };
    document.addEventListener("visibilitychange", vis);
    canvas.addEventListener("webglcontextlost", lost);
    this.drop.push(() => size.disconnect(), () => theme.disconnect(), () => document.removeEventListener("visibilitychange", vis), () => ["pointermove", "pointerdown", "keydown", "focus"].forEach((e) => window.removeEventListener(e, here)), () => canvas.removeEventListener("webglcontextlost", lost));
    // The words are drawn again once TAIZU's own typeface has loaded.
    document.fonts?.ready.then(() => { this.wordTexture(); this.wake(); }).catch(() => {});
  }

  /** at: true jumps straight to the new look (the page-change lens shows it), false glides there. */
  set(next: Partial<Scene>, jump = false) {
    const was = this.scene.hero;
    this.scene = { ...this.scene, ...next };
    if (was && !this.scene.hero) this.fly = 1;
    if (jump) this.ready = false;
    this.wake();
  }

  stop() {
    this.sleep();
    this.drop.forEach((f) => f());
    this.drop = [];
  }

  // Distance to the mark, stored as a small picture the shader reads. One loop at start-up, about 10 ms.
  private shapeTexture() {
    const { gl } = this, W = 160, H = 80, { n, x, y } = markShape(128);
    const data = new Float32Array(W * H * 2 * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const qx = ((i + 0.5) / W - 0.5) * 208, qy = ((j + 0.5) / H - 0.5) * 104;
      let best = 1e9, bx = 0, by = 0, where = 0, sign = 1;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        const ex = x[b] - x[a], ey = y[b] - y[a], wx = qx - x[a], wy = qy - y[a];
        const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
        const dx = wx - ex * t, dy = wy - ey * t, d = dx * dx + dy * dy;
        if (d < best) { best = d; bx = dx; by = dy; where = (a - t) / n; }
        const c1 = qy >= y[a], c2 = qy < y[b], c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign;
      }
      const d = Math.sqrt(best) || 1e-4, k = (j * W + i) * 4, m = ((j + H) * W + i) * 4;
      data[k] = d * sign;
      data[k + 1] = (bx / d) * sign;
      data[k + 2] = (by / d) * sign;
      data[m] = Math.cos(where * Math.PI * 2);
      data[m + 1] = Math.sin(where * Math.PI * 2);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H * 2, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private words: WebGLTexture | null = null;
  private wordTexture() {
    const { gl } = this, c = document.createElement("canvas");
    const fits = Math.min(1, gl.getParameter(gl.MAX_TEXTURE_SIZE) / STRIP_W); // some old phones allow only half of it
    c.width = STRIP_W * fits;
    c.height = STRIP_H * fits;
    const g = c.getContext("2d")!;
    g.scale(fits, fits);
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display") || "sans-serif";
    g.fillStyle = "#fff";
    g.textBaseline = "middle";
    let size = 190;
    const widths = () => { g.font = `600 ${size}px ${family}`; return WORDS.map((w) => g.measureText(w).width); };
    let all = widths(), total = all.reduce((a, b) => a + b, 0);
    while (total > STRIP_W * 0.8 && size > 90) { size -= 6; all = widths(); total = all.reduce((a, b) => a + b, 0); }
    const gap = (STRIP_W - total) / WORDS.length;
    let x = gap / 2;
    WORDS.forEach((w, i) => { g.fillText(w, x, STRIP_H * 0.5); x += all[i] + gap; });
    this.words ??= gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.words);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  wake() {
    if (this.raf || document.hidden || !this.drop.length) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (t: number) => {
    // 60 pictures a second are enough for soft light, also on faster screens. Flying through the glasses uses them all.
    if (this.last && t - this.last < 9.5 && !this.fly) { this.raf = requestAnimationFrame(this.frame); return; }
    const raw = this.last ? (t - this.last) / 1000 : 1 / 60, dt = Math.min(0.05, raw);
    this.last = t;
    const moving = this.step(dt);
    this.draw();
    if (!document.documentElement.dataset.light) document.documentElement.dataset.light = "1";
    // Too slow for this device: draw fewer pixels.
    if (this.scene.hero && raw < 0.5) {
      this.slow = raw > 0.026 ? this.slow + 1 : Math.max(0, this.slow - 0.25);
      if (this.slow > 24 && this.scale > 0.45) { this.scale *= 0.75; this.slow = 0; }
    }
    this.raf = moving ? requestAnimationFrame(this.frame) : 0;
  };

  // Moves every value towards the scene. Returns whether anything is still moving.
  private step(dt: number): boolean {
    const n = this.now, s = this.scene, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const still = this.calmly.matches;
    const alone = performance.now() - this.touched > 60_000;
    const day = document.documentElement.dataset.theme === "light" ? 1 : 0;
    const big = Math.max(w * 1.1, Math.min(h * 0.9, w * 1.72)) / 160;
    const goal = s.hero
      ? { cx: s.hero.left + s.hero.width / 2 + this.look.x * 16, cy: s.hero.top + s.hero.height / 2 + this.look.y * 9, k: s.hero.width / 160 }
      : { cx: s.seat?.x ?? w / 2, cy: (s.seat?.y ?? h) + big * (8.6 + s.calm * 13), k: big };
    const hue = COLORS[s.section];
    const target = { glass: s.hero ? 1 : 0, words: s.hero ? 1 : 0, calm: s.calm, rims: s.hero ? 0 : 1, busy: s.busy ? 1 : 0, day, grid: s.section === "code" && !s.hero ? 1 : 0 };
    if (!this.ready || still) {
      Object.assign(n, goal, target, { warm: [...hue.warm], cool: [...hue.cool], line: [...hue.line] });
      if (still) n.draw = 1;
      this.ready = true;
      this.fly = 0;
      this.time += dt;
      this.head = (this.head + dt * 0.3) % 1;
      return !still && ((Boolean(s.hero) && !alone) || s.busy || n.draw < 1);
    }
    let moving = (Boolean(s.hero) && !alone) || s.busy || Boolean(s.sound);
    const loud = s.sound?.().level ?? 0;
    n.voice = ease(n.voice, loud, dt, loud > n.voice ? 20 : 6);
    if (n.voice > 0) moving = true;
    const go = <K extends keyof typeof target>(key: K, speed: number) => {
      n[key] = ease(n[key], target[key], dt, speed);
      if (n[key] !== target[key]) moving = true;
    };
    go("glass", this.fly ? 3.2 : 8); go("words", 6); go("calm", 3); go("rims", 2.6); go("busy", 4); go("day", 9); go("grid", 5);
    // Flying through the glasses: they grow faster and faster, then settle as the large rims.
    const pull = s.hero ? 5 : this.fly ? 3.4 : 9;
    for (const key of ["cx", "cy"] as const) { n[key] = ease(n[key], goal[key], dt, pull); if (Math.abs(n[key] - goal[key]) > 0.3) moving = true; else n[key] = goal[key]; }
    n.k = Math.exp(ease(Math.log(n.k), Math.log(goal.k), dt, pull));
    if (Math.abs(n.k / goal.k - 1) > 0.002) moving = true; else { n.k = goal.k; this.fly = 0; }
    for (const key of ["warm", "cool", "line"] as const) for (let i = 0; i < 3; i++) { n[key][i] = ease(n[key][i], hue[key][i], dt, 4); if (n[key][i] !== hue[key][i]) moving = true; }
    if (n.draw < 1) { this.born += dt; n.draw = Math.min(1, 1 - Math.pow(1 - Math.min(1, Math.max(0, this.born - 0.15) / 1.5), 3)); moving = true; }
    const pace = s.hero ? 1 : 0.35 + n.busy * 1.6;
    this.time += dt * pace;
    this.drift += dt * (s.hero ? Math.min(64, Math.max(34, w * 0.045)) : 0);
    this.head = (this.head + dt * (s.hero ? 0.13 : 0.24)) % 1;
    return moving;
  }

  private draw() {
    const { gl, at, now: n, canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.scale;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(at.R, cw, ch);
    gl.uniform1f(at.P, cw / w);
    gl.uniform1f(at.T, this.time);
    gl.uniform1f(at.G, n.glass);
    gl.uniform1f(at.L, n.day);
    gl.uniform1f(at.A, n.calm);
    gl.uniform1f(at.B, n.rims);
    gl.uniform1f(at.H, n.grid);
    gl.uniform1f(at.V, n.voice);
    gl.uniform3f(at.M, n.cx, n.cy, n.k);
    gl.uniform3fv(at.W, n.warm);
    gl.uniform3fv(at.C, n.cool);
    gl.uniform3fv(at.F, n.line);
    gl.uniform3f(at.E, Math.max(n.busy, n.glass * 0.55), this.head, n.draw);
    gl.uniform4f(at.X, this.drift, n.k * 47, n.words, n.cy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// One light for the whole site. Pages say what they need; the canvas in the layout follows.
let current: Light | null = null;
let waiting: Partial<Scene> = {};
export function mountLight(canvas: HTMLCanvasElement): () => void {
  current = Light.start(canvas);
  current?.set(waiting, true);
  return () => { current?.stop(); current = null; };
}
export function setLight(scene: Partial<Scene>, jump = false) {
  waiting = { ...waiting, ...scene };
  current?.set(scene, jump);
}

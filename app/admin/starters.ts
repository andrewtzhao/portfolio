/* Working examples to start from. Change anything in them. */

export const LIVE_STARTERS = [
  {
    name: "PID tuner",
    code: `<canvas id="graph" height="240" style="width:100%"></canvas>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px;margin-top:12px">
  <label>P <output></output><input type="range" min="0" max="12" step="0.1" value="5" style="width:100%"></label>
  <label>I <output></output><input type="range" min="0" max="8" step="0.1" value="1.5" style="width:100%"></label>
  <label>D <output></output><input type="range" min="0" max="5" step="0.1" value="0.6" style="width:100%"></label>
</div>
<style>input{accent-color:var(--ink)}</style>
<script>
const canvas = document.getElementById("graph"), ctx = canvas.getContext("2d");
const inputs = [...document.querySelectorAll("input")];
const color = (name) => { canvas.style.color = "var(" + name + ")"; return getComputedStyle(canvas).color; };

function draw() {
  const [kp, ki, kd] = inputs.map((i) => { i.previousElementSibling.value = i.value; return +i.value; });
  const w = canvas.width = canvas.clientWidth * devicePixelRatio;
  const h = canvas.height = 240 * devicePixelRatio;
  const y = (v) => h - (v / 2) * h;
  ctx.lineWidth = 1.5 * devicePixelRatio;

  // The target
  ctx.strokeStyle = color("--muted");
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.moveTo(0, y(1)); ctx.lineTo(w, y(1)); ctx.stroke();
  ctx.setLineDash([]);

  // A mass with some friction, pushed toward the target for 8 seconds
  let pos = 0, vel = 0, sum = 0;
  const dt = 0.004;
  ctx.strokeStyle = color("--ink");
  ctx.beginPath();
  for (let t = 0; t < 8; t += dt) {
    const error = 1 - pos;
    sum += error * dt;
    vel += (kp * error + ki * sum - kd * vel - 0.8 * vel) * dt;
    pos += vel * dt;
    ctx.lineTo((t / 8) * w, y(Math.max(-1, Math.min(3, pos))));
  }
  ctx.stroke();
}
inputs.forEach((i) => i.addEventListener("input", draw));
addEventListener("resize", draw);
draw();
</script>`,
  },
  {
    name: "Double pendulum",
    code: `<canvas id="c" height="360" style="width:100%;touch-action:none;cursor:grab"></canvas>
<script>
const c = document.getElementById("c"), ctx = c.getContext("2d");
const ink = () => getComputedStyle(document.body).color;
let a = 2.1, b = 2.6, va = 0, vb = 0, held = false, trail = [];
const g = 12, scale = 80;

function step(dt) {
  // Both arms are 1 long and both weights are 1
  const d = a - b, m = 3 - Math.cos(2 * d);
  const aa = (-3 * g * Math.sin(a) - g * Math.sin(a - 2 * b) - 2 * Math.sin(d) * (vb * vb + va * va * Math.cos(d))) / m;
  const ab = (2 * Math.sin(d) * (2 * va * va + 2 * g * Math.cos(a) + vb * vb * Math.cos(d))) / m;
  va += aa * dt; vb += ab * dt; a += va * dt; b += vb * dt;
}
function draw() {
  const r = devicePixelRatio, w = c.clientWidth, h = 360;
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); trail = []; }
  c.height = h * r;
  ctx.scale(r, r); ctx.translate(w / 2, h / 2 - 20);
  if (!held) for (let i = 0; i < 16; i++) step(1 / 960);
  const x1 = Math.sin(a) * scale, y1 = Math.cos(a) * scale;
  const x2 = x1 + Math.sin(b) * scale, y2 = y1 + Math.cos(b) * scale;
  trail.push([x2, y2]); if (trail.length > 240) trail.shift();
  ctx.strokeStyle = ctx.fillStyle = ink();
  trail.forEach((p, i) => { if (!i) return; ctx.globalAlpha = (i / trail.length) * 0.5; ctx.beginPath(); ctx.moveTo(...trail[i - 1]); ctx.lineTo(...p); ctx.stroke(); });
  ctx.globalAlpha = 1; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  for (const [x, y, s] of [[0, 0, 3], [x1, y1, 7], [x2, y2, 7]]) { ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); }
  requestAnimationFrame(draw);
}
// Drag to set the arms, let go to drop them
const aim = (e) => {
  const box = c.getBoundingClientRect(), x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - 160;
  a = Math.atan2(x, y); b = a + 0.6; va = vb = 0; trail = [];
};
c.onpointerdown = (e) => { held = true; c.setPointerCapture(e.pointerId); aim(e); };
c.onpointermove = (e) => held && aim(e);
c.onpointerup = c.onpointercancel = () => (held = false);
draw();
</script>`,
  },
];

export const JS_STARTERS = [
  {
    name: "Drafting crosshair",
    code: `// Two thin lines follow the mouse, with its position, like in CAD
if (matchMedia("(hover: hover)").matches) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9;opacity:0;transition:opacity .2s;font:11px ui-monospace,monospace";
  box.innerHTML = '<i></i><i></i><span></span>';
  const [across, down, label] = box.children;
  for (const line of [across, down]) line.style.cssText = "position:absolute;background:currentColor;opacity:.18";
  across.style.cssText += ";left:0;right:0;height:1px";
  down.style.cssText += ";top:0;bottom:0;width:1px";
  label.style.cssText = "position:absolute;padding:6px 8px;opacity:.6";
  (document.querySelector("[data-part=header]")?.parentElement ?? document.body).append(box);
  addEventListener("pointermove", (e) => {
    if (!box.isConnected) return;
    box.style.opacity = 1;
    across.style.top = label.style.top = e.clientY + "px";
    down.style.left = label.style.left = e.clientX + "px";
    label.textContent = Math.round(e.clientX) + ", " + Math.round(e.clientY + scrollY);
  });
  document.documentElement.addEventListener("pointerleave", () => (box.style.opacity = 0));
}`,
  },
  {
    name: "Keyboard shortcuts",
    code: `// 1 to 9 opens that project, r opens the resume, h goes home
const projects = [...document.querySelectorAll("a[data-part=project]")];
document.body.onkeydown = (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, [role=application]")) return;
  if (e.key === "r") location.href = "/resume";
  else if (e.key === "h") location.href = "/";
  else projects[e.key - 1]?.click();
};`,
  },
];

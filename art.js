const canvas = document.querySelector("#knot");
const pen = canvas.getContext("2d");
const motion = document.querySelector("#motion");
const {sin, cos, PI} = Math;
const tau = 2 * PI;
let angle = .3;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let dragStart;
let lastFrame = 0;

// Cross sections of a trefoil, oriented perpendicular to its tangent.
function ring(t) {
  const x = sin(t) + 2 * sin(2*t);
  const y = cos(t) - 2 * cos(2*t);
  const z = -sin(3*t);
  const dx = cos(t) + 4*cos(2*t);
  const dy = -sin(t) + 4*sin(2*t);
  const dz = -3*cos(3*t);
  const flat = Math.hypot(dx, dy);
  const length = Math.hypot(flat, dz);
  const points = [];
  for (let j = 0; j < 44; j++) {
    const a = .71*cos(tau*j/44);
    const b = .71*sin(tau*j/44);
    points.push([
      x - a*dy/flat - b*dx*dz/(flat*length),
      y + a*dx/flat - b*dy*dz/(flat*length),
      z + b*flat/length
    ]);
  }
  return points;
}

const rings = Array.from({length: 200}, (_, i) => ring(tau*i/200));
function draw() {
  const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
  if (canvas.width !== width) {
    canvas.width = width;
    canvas.height = Math.round(width/1.1);
  }
  pen.clearRect(0, 0, width, canvas.height);
  const zoom = width / 7.75;
  const tilt = .38 + .21*sin(angle);
  const paths = rings.map(points => {
    const path = new Path2D();
    let depth = 0;
    for (const [x,y,z] of points) {
      const u = x*cos(angle) - y*sin(angle);
      const v = x*sin(angle) + y*cos(angle);
      depth += v*sin(tilt) + z*cos(tilt);
      path.lineTo(width/2 + zoom*u, canvas.height/2 + zoom*(v*cos(tilt)-z*sin(tilt)));
    }
    path.closePath();
    return {path, depth: depth/points.length};
  });
  paths.sort((a,b) => a.depth - b.depth);
  pen.lineWidth = width/440;
  for (const {path,depth} of paths) {
    pen.fillStyle = "rgba(41,17,21,.72)";
    pen.fill(path);
    pen.strokeStyle = `hsl(${15+depth*5} 100% ${58+depth*11}%)`;
    pen.stroke(path);
  }
}

function animate(time) {
  if (!playing) return;
  if (time-lastFrame > 40) {
    angle += .004;
    draw();
    lastFrame = time;
  }
  requestAnimationFrame(animate);
}
function setMotion(active) {
  if (active && !playing) requestAnimationFrame(animate);
  playing = active;
  motion.textContent = active ? "Pausar" : "Animar";
}
motion.onclick = () => setMotion(!playing);
canvas.onpointerdown = event => {
  canvas.setPointerCapture(event.pointerId);
  dragStart = event.clientX;
  setMotion(false);
};
canvas.onpointermove = event => {
  if (dragStart === undefined) return;
  angle += (event.clientX - dragStart) / 100;
  dragStart = event.clientX;
  draw();
};
canvas.onlostpointercapture = () => { dragStart = undefined; };
new ResizeObserver(draw).observe(canvas);
setMotion(playing);
requestAnimationFrame(animate);

function illustrate(cover, index) {
  cover.width = 780;
  cover.height = 400;
  const ctx = cover.getContext("2d");
  ctx.fillStyle = ["#ff6536", "#b3f4ca", "#a19aff"][index%3];
  ctx.fillRect(0,0,780,400);
  ctx.translate(390,200);
  ctx.strokeStyle = "#181525";
  ctx.lineWidth = 3;
  for (let i=0; i<32; i++) {
    ctx.beginPath();
    if (index%3 === 0) {
      ctx.ellipse((i-16)*18, 68*sin(i/5), 95, 172, .65, 0, tau);
    } else if (index%3 === 1) {
      ctx.rotate(.056);
      ctx.rect(-55-i*7, -55-i*7, 110+i*14, 110+i*14);
    } else {
      ctx.ellipse(120*cos(i/5), 58*sin(i/5), 193, 104, i/10, 0, tau);
    }
    ctx.stroke();
  }
}

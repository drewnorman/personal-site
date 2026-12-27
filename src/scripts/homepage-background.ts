type Point = { x: number; y: number };
type Particle = Point & { vx: number; vy: number };

// Wrap outside both connection radii so lines never pop at the viewport edges.
const padding = 160;
const frameInterval = 1000 / 30;

function drawConnection(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  start: Point,
  end: Point,
  maxDistance: number,
) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= maxDistance * maxDistance) return;

  const width = Math.abs(dx);
  const height = Math.abs(dy);
  const diagonal = Math.min(width, height);
  const lead = Math.abs(width - height) / 2;
  // Center a 45-degree diagonal between two short, parallel segments.
  const offsetX = width >= height ? Math.sign(dx) * lead : 0;
  const offsetY = width < height ? Math.sign(dy) * lead : 0;
  const radius = Math.min(8, lead, diagonal / 2);

  context.globalAlpha = 1 - Math.sqrt(distanceSquared) / maxDistance;
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.arcTo(start.x + offsetX, start.y + offsetY, end.x - offsetX, end.y - offsetY, radius);
  context.arcTo(end.x - offsetX, end.y - offsetY, end.x, end.y, radius);
  context.lineTo(end.x, end.y);
  context.stroke();
}

export function initializeHomepageBackground(canvas: HTMLCanvasElement, playback: HTMLButtonElement) {
  const surface = canvas.transferControlToOffscreen?.() ?? canvas;
  const context = surface.getContext('2d');
  if (!context) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const points: Particle[] = [];
  let width = 0;
  let height = 0;
  let pointer: Point | undefined;
  let paused = false;
  let frame = 0;
  let previous = 0;

  const draw = (seconds: number) => {
    context.clearRect(0, 0, width, height);
    const spanX = width + 2 * padding;
    const spanY = height + 2 * padding;

    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      point.x += point.vx * seconds;
      point.y += point.vy * seconds;
      if (point.x < -padding) point.x += spanX;
      if (point.x > width + padding) point.x -= spanX;
      if (point.y < -padding) point.y += spanY;
      if (point.y > height + padding) point.y -= spanY;

      context.globalAlpha = 0.55;
      context.beginPath();
      context.arc(point.x, point.y, 1.25, 0, 2 * Math.PI);
      context.fill();

      // Earlier points have already moved. Visit each pair just once.
      for (let j = 0; j < i; j++) {
        drawConnection(context, point, points[j], 144);
      }
      if (pointer) drawConnection(context, point, pointer, 156);
    }
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;

    // Use CSS coordinates for motion and cap the backing buffer on high-DPI screens.
    const scale = Math.min(devicePixelRatio, Math.sqrt(8_000_000 / (w * h)));
    surface.width = Math.round(w * scale);
    surface.height = Math.round(h * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.strokeStyle = context.fillStyle = '#fff';
    context.lineWidth = 1.4;
    context.lineCap = 'round';

    const spanX = w + 2 * padding;
    const spanY = h + 2 * padding;
    const count = Math.round(spanX * spanY / Math.max(14_000, w * h / 82));
    points.length = Math.min(points.length, count);
    for (const point of points) {
      point.x = (point.x + padding) * spanX / (width + 2 * padding) - padding;
      point.y = (point.y + padding) * spanY / (height + 2 * padding) - padding;
    }
    while (points.length < count) {
      const angle = Math.random() * 2 * Math.PI;
      points.push({
        x: Math.random() * spanX - padding,
        y: Math.random() * spanY - padding,
        vx: Math.cos(angle) * 13.5,
        vy: Math.sin(angle) * 13.5,
      });
    }

    width = w;
    height = h;
    draw(0);
  };

  function tick(now: number) {
    const elapsed = now - previous;
    if (elapsed >= frameInterval - 0.5) {
      draw(Math.min(elapsed, 100) / 1000);
      previous = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    cancelAnimationFrame(frame);
    if (paused || reducedMotion.matches || document.hidden) {
      pointer = undefined;
      return;
    }
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }

  window.addEventListener('pointermove', event => {
    pointer = event.pointerType === 'touch' ? undefined : { x: event.clientX, y: event.clientY };
  });
  document.documentElement.addEventListener('pointerleave', () => { pointer = undefined; });
  playback.addEventListener('click', () => {
    paused = !paused;
    const label = paused ? 'Resume background' : 'Pause background';
    playback.dataset.paused = String(paused);
    playback.setAttribute('aria-label', label);
    playback.title = label;
    updatePlayback();
  });
  reducedMotion.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
  new ResizeObserver(resize).observe(canvas);
  playback.hidden = false;
  updatePlayback();
}

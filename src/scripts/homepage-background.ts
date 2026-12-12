import type { BackgroundDrawContext, Container, ICoordinates } from '@tsparticles/engine';

function drawConnection(
  context: BackgroundDrawContext,
  start: ICoordinates,
  end: ICoordinates,
  maxDistance: number,
  cornerRadius: number,
) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const width = Math.abs(dx);
  const height = Math.abs(dy);
  const diagonal = Math.min(width, height);
  const lead = Math.abs(width - height) / 2;
  // Center a 45-degree diagonal between two short, parallel segments.
  const offsetX = width >= height ? Math.sign(dx) * lead : 0;
  const offsetY = width < height ? Math.sign(dy) * lead : 0;
  const radius = Math.min(cornerRadius, lead, diagonal / 2);

  context.globalAlpha = Math.max(0, 1 - Math.hypot(dx, dy) / maxDistance);
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.arcTo(start.x + offsetX, start.y + offsetY, end.x - offsetX, end.y - offsetY, radius);
  context.arcTo(end.x - offsetX, end.y - offsetY, end.x, end.y, radius);
  context.lineTo(end.x, end.y);
  context.stroke();
}

function drawConnections(context: BackgroundDrawContext, container: Container, pointer?: ICoordinates) {
  const scale = container.retina.pixelRatio;
  const radius = 144 * scale;
  const cornerRadius = 8 * scale;
  const points = container.particles;

  context.save();
  context.strokeStyle = '#fff';
  context.lineWidth = 1.4 * scale;
  context.lineCap = 'round';

  for (let index = 0; index < points.count; index++) {
    const point = points.get(index);

    if (!point || point.destroyed || point.spawning) {
      continue;
    }

    const start = point.getPosition();

    for (const neighbor of points.grid.queryCircle(start, radius)) {
      if (neighbor.id > point.id) {
        drawConnection(context, start, neighbor.getPosition(), radius, cornerRadius);
      }
    }
  }

  if (pointer) {
    const cursor = { x: pointer.x * scale, y: pointer.y * scale };
    const hoverRadius = 156 * scale;

    for (const point of points.grid.queryCircle(cursor, hoverRadius)) {
      drawConnection(context, point.getPosition(), cursor, hoverRadius, cornerRadius);
    }
  }

  context.restore();
}

export function initializeHomepageBackground(canvas: HTMLCanvasElement, playback: HTMLButtonElement) {
  const viewport = canvas.parentElement;

  if (!viewport) {
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const particleCount = () => {
    const viewportArea = viewport.clientWidth * viewport.clientHeight;
    const areaPerParticle = Math.max(14_000, viewportArea / 82);
    return Math.round(canvas.clientWidth * canvas.clientHeight / areaPerParticle);
  };
  let particles: Container | undefined;
  let initialization: Promise<void> | undefined;
  let paused = false;
  let pointer: ICoordinates | undefined;

  function updatePlayback() {
    if (document.hidden) {
      pointer = undefined;
    }

    const shouldPlay = !paused && !reducedMotion.matches && !document.hidden;

    if (particles) {
      if (shouldPlay) {
        particles.play();
      } else {
        particles.pause();
      }
    } else if (shouldPlay) {
      initialization ??= loadBackground();
    }
  }

  async function loadBackground() {
    try {
      const [{ tsParticles }, { loadSlim }] = await Promise.all([
        import('@tsparticles/engine'),
        import('@tsparticles/slim'),
      ]);
      await loadSlim(tsParticles);

      const background = await tsParticles.load({
        element: canvas,
        options: {
          autoPlay: false,
          fullScreen: false,
          fpsLimit: 30,
          // Leave room for the padded canvas on higher-density displays.
          detectRetina: canvas.clientWidth * canvas.clientHeight * window.devicePixelRatio ** 2 <= 8_000_000,
          resize: { enable: false },
          // Keep visibility changes and the visitor's pause choice in sync.
          pauseOnBlur: false,
          pauseOnOutsideViewport: false,
          background: {
            draw(context: BackgroundDrawContext) {
              if (particles) {
                drawConnections(context, particles, pointer);
              }
            },
          },
          particles: {
            move: { enable: true, speed: 0.45, warp: true, outModes: { default: 'out' } },
            number: { value: particleCount() },
            opacity: { value: 0.55 },
            paint: { color: { value: '#fff' } },
            size: { value: 1.25 },
          },
        },
      });

      if (!background?.canvas.renderCanvas?.getContext('2d')) {
        background?.destroy();
        return;
      }

      particles = background;

      new ResizeObserver(async () => {
        const { width, height } = background.canvas.size;
        await background.canvas.windowResize();
        const points = background.particles;
        const difference = particleCount() - points.count;

        if (difference > 0) {
          points.push(difference);
        } else if (difference < 0) {
          points.removeQuantity(-difference);
        }

        if (!background.animationStatus && (width !== background.canvas.size.width || height !== background.canvas.size.height)) {
          background.draw(true);
        }
      }).observe(canvas);

      window.addEventListener('pointermove', (event) => {
        const { left, top } = canvas.getBoundingClientRect();
        pointer = event.pointerType === 'touch' ? undefined : { x: event.clientX - left, y: event.clientY - top };
      }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { pointer = undefined; });

      canvas.classList.remove('invisible');
      playback.classList.remove('invisible');
      updatePlayback();
    } catch (error) {
      console.warn('Could not initialize the homepage background.', error);
    }
  }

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
  updatePlayback();
}

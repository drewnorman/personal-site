import type { Container } from '@tsparticles/engine';

const particleColor = '#10242d';

export function initializeHomepageBackground(canvas: HTMLCanvasElement, playback: HTMLButtonElement) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrowViewport = window.matchMedia('(max-width: 600px)');
  const particleCount = () => narrowViewport.matches ? 24 : 58;
  let particles: Container | undefined;
  let initialization: Promise<void> | undefined;
  let paused = false;

  function updatePlayback() {
    const shouldPlay = !paused && !reducedMotion.matches && !document.hidden;

    if (particles) {
      if (shouldPlay) {
        const points = particles.particles;
        const difference = particleCount() - points.count;

        if (difference > 0) {
          points.push(difference);
        } else if (difference < 0) {
          points.removeQuantity(-difference);
        }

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
          // Keep visibility changes and the visitor's pause choice in sync.
          pauseOnBlur: false,
          pauseOnOutsideViewport: false,
          particles: {
            links: { enable: true, color: particleColor, distance: 155, opacity: 0.85, width: 1.4 },
            move: { enable: true, speed: 0.45, outModes: { default: 'out' } },
            number: { value: particleCount() },
            opacity: { value: 0.45 },
            paint: { color: { value: particleColor } },
            size: { value: { min: 1, max: 1.8 } },
          },
          interactivity: {
            detectsOn: 'window',
            events: {
              onHover: { enable: window.matchMedia('(any-hover: hover)').matches, mode: 'grab' },
            },
            modes: { grab: { distance: 160, links: { opacity: 1 } } },
          },
        },
      });

      if (!background?.canvas.renderCanvas?.getContext('2d')) {
        background?.destroy();
        return;
      }

      particles = background;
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
  narrowViewport.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
  updatePlayback();
}

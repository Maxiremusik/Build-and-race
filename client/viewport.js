// Fixed elements use layout coordinates, even when a keyboard or pinch zoom
// leaves only a panned part of the current frame visible.
export function followViewport(target, signal = undefined) {
  const visible = window.visualViewport;
  let previous = '';
  function fit() {
    const { offsetLeft, offsetTop, width, height } = visible ?? {
      offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight,
    };
    const bounds = [offsetLeft, offsetTop, width, height, innerWidth, innerHeight].join();
    if (width <= 0 || height <= 0 || previous === bounds) return;
    previous = bounds;
    target.style.setProperty('--view-x', offsetLeft + 'px');
    target.style.setProperty('--view-y', offsetTop + 'px');
    target.style.setProperty('--view-width', width === innerWidth ? '100%' : width + 'px');
    target.style.setProperty('--view-height', height === innerHeight ? '100dvh' : height + 'px');
    // On mobile the browser can pan to the field before the dialog shrinks.
    const field = document.activeElement;
    if (target.contains(field) && field.matches('input, textarea, select')) {
      requestAnimationFrame(() => {
        if (field === document.activeElement)
          field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }
  }
  fit();
  visible?.addEventListener('resize', fit, { signal });
  visible?.addEventListener('scroll', fit, { signal });
  window.addEventListener('resize', fit, { signal });
  document.addEventListener('fullscreenchange', fit, { signal });
  return fit;
}

export const turnHint = navigator.language.startsWith('en')
  ? 'Turn your phone sideways for a wider view.'
  : 'Dreh dein Handy für mehr Platz ins Querformat.';

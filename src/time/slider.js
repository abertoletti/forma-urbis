import { shiftYear } from './axis.js';

export function bindYearSlider(elAxis, track, getAxis, getYear, setYear, stopPlayback) {
  let drag = false;
  const yearFromPointer = (e) => {
    const r = track.getBoundingClientRect();
    return getAxis().year((e.clientX - r.left) / r.width);
  };
  elAxis.addEventListener('pointerdown', (e) => {
    drag = true;
    elAxis.setPointerCapture(e.pointerId);
    stopPlayback();
    setYear(yearFromPointer(e));
  });
  elAxis.addEventListener('pointermove', (e) => drag && setYear(yearFromPointer(e)));
  elAxis.addEventListener('pointerup', () => (drag = false));
  elAxis.addEventListener('pointercancel', () => (drag = false));
  elAxis.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 1;
    const map = {
      ArrowRight: () => shiftYear(getYear(), step),
      ArrowUp: () => shiftYear(getYear(), step),
      ArrowLeft: () => shiftYear(getYear(), -step),
      ArrowDown: () => shiftYear(getYear(), -step),
      PageUp: () => shiftYear(getYear(), 10),
      PageDown: () => shiftYear(getYear(), -10),
      Home: () => getAxis().from,
      End: () => getAxis().a,
    };
    if (map[e.key]) {
      e.preventDefault();
      stopPlayback();
      setYear(map[e.key]());
    }
  });
}

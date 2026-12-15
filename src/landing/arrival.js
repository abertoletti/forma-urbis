// Continue from the geographic point into the city's own camera, across page navigation.
let flight;
function resetFlight() {
  if (!flight) return;
  flight.zoom.cancel();
  flight.overlay.remove();
  delete flight.pin.dataset.arrival;
  document.body.classList.remove('departing');
  flight = null;
}
window.addEventListener('pageshow', resetFlight);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') resetFlight();
});

export function enterCity(city, href, pin) {
  if (flight) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !pin.animate) {
    location.assign(href);
    return;
  }

  const map = document.getElementById('city-map');
  const box = map.getBoundingClientRect();
  const point = pin.getScreenCTM();
  const dx = innerWidth / 2 - point.e;
  const dy = innerHeight / 2 - point.f;
  const overlay = document.createElement('div');
  overlay.className = 'arrival';
  overlay.setAttribute('role', 'status');
  overlay.textContent = city.name + ' · Forma Urbis';
  document.body.append(overlay);
  document.body.classList.add('departing');

  const origin = `${point.e - box.left}px ${point.f - box.top}px`;
  const zoom = map.animate([
    { transformOrigin: origin, transform: 'none' },
    { transformOrigin: origin, transform: `translate(${dx}px, ${dy}px) scale(3)`, offset: .62 },
    { transformOrigin: origin, transform: `translate(${dx}px, ${dy}px) scale(16)` },
  ], { duration: 1100, easing: 'cubic-bezier(.42,0,.68,1)', fill: 'forwards' });
  pin.dataset.arrival = "";
  flight = { zoom, overlay, pin };
  zoom.onfinish = () => {
    if (flight?.zoom === zoom) location.assign(href + '#from-map');
  };
}

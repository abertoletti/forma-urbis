import cities from './cities.json';
import { body, clean, title } from './report-text.js';

const ISSUES = 'https://github.com/abertoletti/forma-urbis/issues/new';
const endpoint = document.querySelector('meta[name="report-endpoint"]').content.trim();
const get = id => document.getElementById(id);
const form = get('report');
const status = get('report-status');

get('report-cities').append(...cities.map(city => Object.assign(document.createElement('option'), { value: city.name })));
const city = new URLSearchParams(location.search).get('city');
if (city) {
  form.elements.city.value = city.slice(0, 80);
  const back = './?' + new URLSearchParams({ city }) + '#mappa';
  get('back-to-map').href = back;
  get('report-return').href = back;
}

function show(section) {
  form.hidden = true;
  section.hidden = false;
  section.focus();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  const report = clean(fields);
  if (!report) {
    status.textContent = 'Indica la città e che cosa non torna.';
    form.elements[form.elements.city.value.trim() ? 'problem' : 'city'].focus();
    return;
  }
  if (endpoint) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    status.textContent = 'Invio in corso…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...report, website: fields.website }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const { url } = await response.json();
      if (url) Object.assign(get('report-issue'), { href: url, hidden: false });
      show(get('report-done'));
      return;
    } catch {
      // The service is unreachable: the text is not lost, it goes through a public issue.
      button.disabled = false;
      status.textContent = '';
    }
  }
  const text = body(report);
  get('report-open').href = ISSUES + '?' + new URLSearchParams({ labels: 'correction', title: title(report), body: text });
  get('report-copy').onclick = async () => {
    await navigator.clipboard.writeText(text);
    get('report-copied').textContent = 'Copiato.';
  };
  show(get('report-fallback'));
});

export function bindAgentLink(container, getCity) {
  const button = container.querySelector('[data-agent-copy]');
  const status = container.querySelector('[data-agent-status]');
  const field = container.querySelector('[data-agent-url]');

  function reset() {
    status.textContent = '';
    field.value = '';
    field.hidden = true;
  }

  button.addEventListener('click', async () => {
    const city = getCity();
    const guide = new URL('./AGENT_GUIDE.md', location.href);
    if (city) guide.searchParams.set('city', city.name);
    let copied = false;
    try {
      await navigator.clipboard.writeText(guide.href);
      copied = true;
    } catch {
      // The URL remains selectable when clipboard permissions are unavailable.
    }
    if (getCity() !== city) return;
    status.textContent = copied ? 'Link copiato.' : 'Copia il link selezionato.';
    field.value = guide.href;
    field.hidden = false;
    if (!copied) {
      field.focus();
      field.select();
    }
  });

  return reset;
}

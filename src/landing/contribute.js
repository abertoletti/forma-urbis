import cities from './cities.json';
import { bindAgentLink } from './agent-link.js';

const name = new URLSearchParams(location.search).get('city');
const city = cities.find(candidate => candidate.name === name);
if (city) {
  document.getElementById('guide-title').textContent = 'Contribuisci alla storia di ' + city.name;
  document.getElementById('back-to-map').href = './?' + new URLSearchParams({ city: city.name }) + '#mappa';
}

bindAgentLink(document.getElementById('contribute-copy'), () => city);

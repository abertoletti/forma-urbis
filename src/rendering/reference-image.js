// A file stays in the current tab. The image is never sent with a contribution.
export function bindReferenceImage(root) {
  const input = root.querySelector('#reference-file');
  const controls = root.querySelector('#reference-controls');
  const image = root.querySelector('#reference-photo');
  const opacity = root.querySelector('#reference-opacity');
  const error = root.querySelector('#reference-error');
  let url;
  function clear() {
    image.hidden = controls.hidden = true;
    image.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
    url = null;
    input.value = '';
    error.textContent = '';
  }
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    clear();
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
      error.textContent = 'Scegli una foto PNG, JPEG o WebP.';
      return;
    }
    image.onload = () => {
      image.style.opacity = opacity.value / 100;
      image.hidden = controls.hidden = false;
    };
    image.onerror = () => { clear(); error.textContent = 'Immagine non leggibile.'; };
    image.src = url = URL.createObjectURL(file);
  });
  opacity.addEventListener('input', () => image.style.opacity = opacity.value / 100);
  root.querySelector('#reference-clear').addEventListener('click', clear);
}

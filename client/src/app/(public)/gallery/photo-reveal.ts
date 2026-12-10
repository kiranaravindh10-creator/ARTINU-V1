/*
  The gallery's photographs, visible as soon as they have downloaded.

  Photo (components/ui/photo.tsx) holds each image at opacity 0 and fades it
  in once React has seen it load. In the gallery's server-rendered HTML the
  images download early - often seconds before the page hydrates on a phone -
  but stayed invisible until hydration, which made the gallery's Largest
  Contentful Paint later than the original's.

  This runs in the page, right after the gallery's markup, before hydration:
  each Photo image that has finished downloading gets opacity 1, so the same
  300 ms fade (Photo's transition) plays the moment the file arrives. Once the
  page is interactive, Photo has marked those images loaded itself, and the
  script takes its inline opacity back off - from then on Photo alone decides,
  exactly as before. Nothing else on the page is touched: only images carrying
  Photo's own fade classes, inside <main>, and only after they have loaded.
*/
export const GALLERY_PHOTO_REVEAL = `(function () {
  var shown = [];
  function reveal(img) {
    if (!img || img.tagName !== 'IMG' || !img.complete || !img.naturalWidth) return;
    if (!img.classList.contains('transition-opacity') || !img.classList.contains('opacity-0')) return;
    if (!img.closest('main')) return;
    img.style.opacity = '1';
    shown.push(img);
  }
  function onLoad(event) { reveal(event.target); }
  document.addEventListener('load', onLoad, true);
  var found = document.querySelectorAll('main img.transition-opacity.opacity-0');
  for (var i = 0; i < found.length; i++) reveal(found[i]);
  var poll = setInterval(function () {
    if (!window.__ARTINUMounted) return;
    clearInterval(poll);
    document.removeEventListener('load', onLoad, true);
    setTimeout(function () {
      for (var j = 0; j < shown.length; j++) {
        if (!shown[j].classList.contains('opacity-0')) shown[j].style.removeProperty('opacity');
      }
    }, 1000);
  }, 100);
})();`;

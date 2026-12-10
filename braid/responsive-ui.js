/* Native scroll/pan zoom keeps touch gestures accessible and selection uses the
 * canvas's rendered bounding box, so zoom does not change world coordinates. */
(function () {
  'use strict';
  var zoom = document.getElementById('mapZoom');
  var viewport = document.getElementById('mapViewport');
  var canvas = document.getElementById('view');
  if (!zoom || !viewport || !canvas) return;
  zoom.addEventListener('change', function () {
    var oldWidth = canvas.getBoundingClientRect().width;
    var cx = (viewport.scrollLeft + viewport.clientWidth / 2) / oldWidth;
    var cy = (viewport.scrollTop + viewport.clientHeight / 2) / oldWidth;
    viewport.style.setProperty('--map-zoom', zoom.value);
    requestAnimationFrame(function () {
      var width = canvas.getBoundingClientRect().width;
      viewport.scrollLeft = cx * width - viewport.clientWidth / 2;
      viewport.scrollTop = cy * width - viewport.clientHeight / 2;
    });
  });
})();

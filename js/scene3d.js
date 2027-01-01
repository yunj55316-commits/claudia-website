/* Loads the black hole scene (js/cosmos/). Three.js comes from the import map in the page head.
   If Three.js or WebGL is unavailable the page simply keeps its flat design. */
(function () {
  "use strict";
  var hero = document.querySelector("[data-hero]");
  if (!hero) return;
  import("/js/cosmos/stage.js")
    .then(function (stage) { stage.start(hero); })
    .catch(function (e) {
      var c = document.getElementById("scene3d");
      if (c) c.remove();
      console.warn("3D scene skipped:", e);
    });
})();

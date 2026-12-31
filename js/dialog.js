/* Styled replacements for the browser's confirm() and prompt() boxes. */
(function (root) {
  "use strict";
  var active = null;

  function open(opts) {
    if (active) active.done(null);
    return new Promise(function (resolve) {
      var last = document.activeElement;
      var wrap = document.createElement("div");
      wrap.className = "dlg";
      wrap.innerHTML = '<form class="dlg-box" role="dialog" aria-modal="true" aria-labelledby="dlg-title">' +
        '<h2 id="dlg-title"></h2><p></p><input type="text" maxlength="120" autocomplete="off">' +
        '<div class="dlg-acts"><button type="button" class="dlg-no">Cancel</button><button type="submit" class="dlg-yes"></button></div></form>';
      var input = wrap.querySelector("input"), yes = wrap.querySelector(".dlg-yes"), no = wrap.querySelector(".dlg-no");
      var asks = opts.value !== undefined;
      wrap.querySelector("h2").textContent = opts.title;
      wrap.querySelector("p").textContent = opts.text || "";
      wrap.querySelector("p").hidden = !opts.text;
      input.hidden = !asks;
      input.value = asks ? opts.value : "";
      input.setAttribute("aria-label", opts.title);
      yes.textContent = opts.ok || "OK";
      if (opts.danger) yes.classList.add("danger");

      function done(result) {
        active = null;
        document.removeEventListener("keydown", key, true);
        wrap.remove();
        if (last && last.focus) last.focus();
        resolve(result);
      }
      function key(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); return; }
        if (e.key !== "Tab") return;
        var items = asks ? [input, no, yes] : [no, yes];
        var i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      }
      wrap.querySelector("form").addEventListener("submit", function (e) {
        e.preventDefault();
        done(asks ? input.value : true);
      });
      wrap.addEventListener("click", function (e) {
        e.stopPropagation();
        if (e.target === wrap || e.target === no) done(null);
      });
      document.addEventListener("keydown", key, true);
      document.body.appendChild(wrap);
      active = { done: done };
      if (asks) { input.focus(); input.select(); } else (opts.danger ? no : yes).focus();
    });
  }

  root.ClaudiaDialog = {
    confirm: function (title, opts) { return open(Object.assign({ title: title }, opts)).then(Boolean); },
    prompt: function (title, value, opts) { return open(Object.assign({ title: title, value: value || "" }, opts)); },
  };
})(window);

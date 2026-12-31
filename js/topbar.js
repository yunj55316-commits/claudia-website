/* Top-right controls: the upgrade popup. The Workspace button is wired in pro.js. */
(function (root) {
  "use strict";
  var PLANS = [
    { id: "pro", name: "Pro", price: 20, tag: "Most popular", line: "For building every week", perks: ["GLM 5.3 Flash model unlocked", "Priority model access", "Everything in Free"] },
    { id: "max", name: "Max", price: 100, tag: "Most power", line: "For heavy work", perks: ["Highest usage limits", "Early access to new plugins and models", "Everything in Pro"] }
  ];
  var pop, picked = "pro", lastFocus = null;

  function card(p) {
    return '<label class="up-card"><input type="radio" name="up-plan" value="' + p.id + '"' + (p.id === picked ? " checked" : "") + ">" +
      '<span class="up-tag">' + p.tag + "</span>" +
      '<span class="up-row"><span class="up-name">' + p.name + '</span><span class="up-dot" aria-hidden="true"></span></span>' +
      '<span class="up-price">$' + p.price + "<small>/month</small></span>" +
      '<span class="up-line">' + p.line + "</span>" +
      "<ul>" + p.perks.map(function (t) { return "<li>" + t + "</li>"; }).join("") + "</ul></label>";
  }
  function label() {
    var p = PLANS[picked === "max" ? 1 : 0];
    pop.querySelector(".up-go").textContent = "Get " + p.name + " · $" + p.price + "/mo";
  }
  function build() {
    pop = document.createElement("div");
    pop.id = "up-pop";
    pop.hidden = true;
    pop.innerHTML = '<div class="up-box" role="dialog" aria-modal="true" aria-labelledby="up-title">' +
      '<div class="up-hero"><button type="button" class="up-x" aria-label="Close">✕</button>' +
      '<div class="up-spark" aria-hidden="true">✦</div>' +
      '<h2 id="up-title">Build more with Claudia</h2><p class="up-why"></p></div>' +
      '<div class="up-body"><div class="up-cards" role="radiogroup" aria-label="Choose a plan">' + PLANS.map(card).join("") + "</div>" +
      '<a class="up-go" href="/upgrade?plan=pro"></a>' +
      '<div class="up-foot">Pay in SOL on Solana · <a href="/upgrade">Compare all plans</a></div></div></div>';
    document.body.appendChild(pop);
    label();
    pop.addEventListener("click", function (e) { if (e.target === pop || e.target.closest(".up-x")) close(); });
    pop.addEventListener("change", function (e) {
      picked = e.target.value;
      pop.querySelector(".up-go").href = "/upgrade?plan=" + picked;
      label();
    });
    document.addEventListener("keydown", function (e) {
      if (pop.hidden) return;
      if (e.key === "Escape") { e.stopPropagation(); close(); return; }
      if (e.key !== "Tab") return;
      var items = pop.querySelectorAll("button, a, input:checked");
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }, true);
  }
  function open(reason) {
    if (!pop) build();
    pop.querySelector(".up-why").textContent = reason || "Unlock a second model and higher limits for your websites and apps.";
    if (pop.hidden) lastFocus = document.activeElement;
    pop.hidden = false;
    pop.querySelector(".up-x").focus();
  }
  function close() {
    pop.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  /* paid accounts never see upgrade buttons */
  function setPlan(plan) { document.body.classList.toggle("is-paid", !!plan && plan !== "free"); }

  document.addEventListener("click", function (e) {
    var a = e.target.closest("#btn-upgrade, #plan-pill-up");
    if (!a) return;
    e.preventDefault();
    open();
  });
  root.ClaudiaUpgrade = { open: open, setPlan: setPlan };
})(window);

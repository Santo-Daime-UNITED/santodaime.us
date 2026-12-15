/* Newcomer application: answers autosave to this browser only (localStorage),
   never uploaded. Download = browser print dialog -> Save as PDF. */
(function () {
  "use strict";
  var STORE_KEY = "cda-newcomer-v1";
  var form = document.getElementById("nc-form");
  var statusEl = document.getElementById("save-status");
  var state = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function save() {
    state._updated = Date.now();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    paintStatus();
  }
  function paintStatus() {
    if (!statusEl) return;
    if (!state._updated) { statusEl.textContent = "Nothing saved yet"; statusEl.className = "save-status"; return; }
    var t = new Date(state._updated);
    statusEl.textContent = "Saved on this device at " + t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    statusEl.className = "save-status ok";
  }

  /* ---- substance table: build cells ---- */
  Array.prototype.forEach.call(form.querySelectorAll("tr[data-row]"), function (tr) {
    var row = tr.getAttribute("data-row");
    var label = tr.cells[0].textContent.trim();
    var td1 = document.createElement("td");
    td1.innerHTML = '<select data-key="subst_' + row + '_yn" aria-label="' + label + ': yes or no"><option value=""></option><option>Yes</option><option>No</option></select>';
    var td2 = document.createElement("td");
    td2.innerHTML = '<input type="text" data-key="subst_' + row + '_amount" aria-label="' + label + ': amount">';
    var td3 = document.createElement("td");
    td3.innerHTML = '<input type="text" data-key="subst_' + row + '_often" aria-label="' + label + ': how often">';
    tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
  });

  /* ---- restore + autosave fields ---- */
  var fields = form.querySelectorAll("[data-key]");
  Array.prototype.forEach.call(fields, function (el) {
    var key = el.getAttribute("data-key");
    if (el.type === "radio") {
      if (state[key] === el.value) el.checked = true;
    } else if (el.type === "checkbox") {
      if (state[key]) el.checked = true;
    } else if (key in state) {
      el.value = state[key];
    }
    var evt = (el.type === "radio" || el.type === "checkbox" || el.tagName === "SELECT") ? "change" : "input";
    el.addEventListener(evt, function () {
      state[key] = (el.type === "checkbox") ? el.checked : el.value;
      save();
    });
  });

  /* ---- signature pads ---- */
  var pads = [];
  Array.prototype.forEach.call(document.querySelectorAll(".sig[data-sig]"), function (wrap) {
    var key = wrap.getAttribute("data-sig");
    var canvas = wrap.querySelector("canvas");
    var ctx = canvas.getContext("2d");
    var drawing = false, last = null, dirty = false;

    function size() {
      var ratio = window.devicePixelRatio || 1;
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1d2a33";
      paint();
    }
    function paint() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!state[key]) return;
      var img = new Image();
      img.onload = function () { ctx.drawImage(img, 0, 0, canvas.clientWidth, canvas.clientHeight); };
      img.src = state[key];
    }
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    canvas.addEventListener("pointerdown", function (e) {
      drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId);
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = "#1d2a33"; ctx.fill();
      dirty = true;
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p;
    });
    function end() {
      if (!drawing) return;
      drawing = false;
      if (dirty) { state[key] = canvas.toDataURL("image/png"); save(); }
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    wrap.querySelector("[data-sig-clear]").addEventListener("click", function () {
      delete state[key]; dirty = false; save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });
    pads.push({ key: key, size: size, wrap: wrap });
    size();
  });
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { pads.forEach(function (p) { p.size(); }); }, 150);
  });

  /* ---- textareas grow to fit their text when printing ---- */
  function fitTextareas() {
    Array.prototype.forEach.call(form.querySelectorAll("input[type=date]"), function (d) { d.classList.toggle("is-empty", !d.value); });
    Array.prototype.forEach.call(form.querySelectorAll("textarea"), function (t) {
      t.style.height = "auto";
      t.style.height = (t.scrollHeight + 4) + "px";
    });
  }
  function unfitTextareas() {
    Array.prototype.forEach.call(form.querySelectorAll("input.is-empty"), function (d) { d.classList.remove("is-empty"); });
    Array.prototype.forEach.call(form.querySelectorAll("textarea"), function (t) { t.style.height = ""; });
  }
  window.addEventListener("beforeprint", fitTextareas);
  window.addEventListener("afterprint", unfitTextareas);

  /* ---- what is still empty ---- */
  function missing() {
    var out = [], seenRadio = {};
    Array.prototype.forEach.call(form.querySelectorAll("[data-key]"), function (el) {
      var key = el.getAttribute("data-key");
      if (el.type === "checkbox" && key.indexOf("reason_") === 0) return;      // optional checks
      if (/^subst_.*_(amount|often)$/.test(key)) return;                      // only when Yes
      if (key === "q7_details" || key === "subst_other_specify") return;     // only when relevant
      if (el.type === "radio") {
        if (seenRadio[key]) return; seenRadio[key] = true;
        if (!state[key]) out.push({ el: el, label: labelFor(el) });
        return;
      }
      if (el.type === "checkbox") { if (!state[key]) out.push({ el: el, label: "Waiver agreement" }); return; }
      if (!String(state[key] || el.value || "").trim()) out.push({ el: el, label: labelFor(el) });
    });
    pads.forEach(function (p) {
      if (!state[p.key]) out.push({ el: p.wrap, label: p.key === "waiver_signature" ? "Signature (waiver)" : "Signature (medical history)" });
    });
    return out;
  }
  function labelFor(el) {
    var li = el.closest("ol.qs > li");
    if (el.type === "radio" && li) return "Question " + (Array.prototype.indexOf.call(li.parentNode.children, li) + 1);
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label");
    var lab = el.closest("label");
    if (lab) return lab.childNodes[0].textContent.trim();
    return el.getAttribute("data-key");
  }

  /* ---- download (print to PDF) ---- */
  var missingBox = document.getElementById("missing");
  document.getElementById("download").addEventListener("click", function () {
    var m = missing();
    if (m.length && missingBox.hidden) {
      missingBox.hidden = false;
      missingBox.innerHTML = "<strong>" + m.length + " item" + (m.length > 1 ? "s are" : " is") +
        " still empty.</strong> Please complete every item, or write N/A where it does not apply.<ul></ul>" +
        '<button type="button" class="link-btn" id="download-anyway">Download anyway</button>';
      var ul = missingBox.querySelector("ul");
      m.forEach(function (item, i) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = "#"; a.textContent = item.label;
        a.addEventListener("click", function (e) {
          e.preventDefault();
          item.el.scrollIntoView({ behavior: "smooth", block: "center" });
          if (item.el.focus) setTimeout(function () { item.el.focus({ preventScroll: true }); }, 400);
        });
        li.appendChild(a); ul.appendChild(li);
      });
      document.getElementById("download-anyway").addEventListener("click", function () { window.print(); });
      return;
    }
    missingBox.hidden = true;
    window.print();
  });

  /* ---- clear everything (two clicks, no browser dialog) ---- */
  var clearBtn = document.getElementById("clear");
  var armed = false, armTimer;
  clearBtn.addEventListener("click", function () {
    if (!armed) {
      armed = true; clearBtn.textContent = "Click again to erase every answer"; clearBtn.classList.add("danger");
      armTimer = setTimeout(function () { armed = false; clearBtn.textContent = "Clear all my answers"; clearBtn.classList.remove("danger"); }, 5000);
      return;
    }
    clearTimeout(armTimer);
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    window.location.reload();
  });

  paintStatus();
})();

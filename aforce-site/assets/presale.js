/* Pre-sale order builder: one-time stick boxes only, handed to Shopify through
   a cart permalink. The price is set once, in shop/index.html (data-price-cents).
   While it is empty no price shows and checkout stays off. Shopify charges its
   own price, so the two must match. */
(function (root) {
  'use strict';
  var STORE = 'https://shop.drinkaforce.com';
  var MAX = 10;

  /* lines: [{ variantId, quantity }] -> checkout URL, or null if nothing valid. */
  function preorderURL(lines, shipBy) {
    var parts = (lines || []).filter(function (l) {
      return /^\d+$/.test(String(l.variantId)) && l.quantity > 0;
    }).map(function (l) { return l.variantId + ':' + Math.min(MAX, Math.floor(l.quantity)); });
    if (!parts.length) return null;
    return STORE + '/cart/' + parts.join(',') +
      '?attributes[' + encodeURIComponent('Order type') + ']=' + encodeURIComponent('Pre-order') +
      '&attributes[' + encodeURIComponent('Ships by') + ']=' + encodeURIComponent(shipBy);
  }
  function money(cents) {
    return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
  }

  function init(doc) {
    var form = doc.getElementById('preorder-form');
    if (!form) return;
    var html = doc.documentElement;
    var preview = html.hasAttribute('data-presale-preview');
    var price = Number(form.dataset.priceCents) || 0;
    var cards = [].slice.call(form.querySelectorAll('[data-variant]'));
    var total = form.querySelector('[data-total]');
    var button = form.querySelector('[data-checkout]');

    var items = [].slice.call(form.querySelectorAll('.ps-item'));
    var thumbs = [].slice.call(form.querySelectorAll('.ps-thumb'));
    var view = form.querySelector('.ps-view');
    var active = 0;

    /* Bring one flavor to the front. Quantities live in the panels, so turning
       the display never changes the order. */
    function show(index) {
      active = (index + cards.length) % cards.length;
      items.forEach(function (el, i) { el.dataset.pos = (i - active + items.length) % items.length; });
      thumbs.forEach(function (el, i) { el.setAttribute('aria-pressed', String(i === active)); });
      cards.forEach(function (el, i) {
        el.toggleAttribute('data-current', i === active);
        el.toggleAttribute('inert', i !== active);
      });
    }
    var startX = null, startY = 0, swiped = false;
    view.addEventListener('touchstart', function (e) {
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; swiped = false;
    }, { passive: true });
    view.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; show(active + (dx < 0 ? 1 : -1)); }
    });

    if (price) cards.forEach(function (c) {
      var el = c.querySelector('.ps-price');
      el.textContent = money(price);
      el.hidden = false;
    });

    function lines() {
      return cards.map(function (c) {
        return { variantId: c.dataset.variant, quantity: Number(c.querySelector('output').value) };
      });
    }
    function render() {
      var n = lines().reduce(function (sum, l) { return sum + l.quantity; }, 0);
      total.textContent = n ? n + (n === 1 ? ' box' : ' boxes') + (price ? ' · ' + money(n * price) : '') : 'Choose your boxes';
      button.disabled = !n || preview || !price;
      button.textContent = preview ? 'Preview · checkout off' : 'Pre-order now';
      cards.forEach(function (c, i) {
        var q = Number(c.querySelector('output').value);
        var badge = thumbs[i].querySelector('.ps-count');
        badge.hidden = !q;
        badge.textContent = q || '';
        c.querySelector('[data-step="-1"]').disabled = q <= 0;
        c.querySelector('[data-step="1"]').disabled = q >= MAX;
      });
    }
    form.addEventListener('click', function (e) {
      var format = e.target.closest('[data-format-to]');
      if (format) {
        form.dataset.format = format.dataset.formatTo;
        form.querySelectorAll('[data-format-to]').forEach(function (el) {
          el.setAttribute('aria-pressed', String(el === format));
        });
        return;
      }
      var go = e.target.closest('[data-go]');
      var turn = e.target.closest('[data-turn]');
      if (go) { if (!swiped) show(Number(go.dataset.go)); swiped = false; return; }
      if (turn) { show(active + Number(turn.dataset.turn)); return; }
      var b = e.target.closest('[data-step]');
      if (!b) return;
      var out = b.closest('[data-variant]').querySelector('output');
      out.value = Math.max(0, Math.min(MAX, Number(out.value) + Number(b.dataset.step)));
      render();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (preview || !price || html.getAttribute('data-presale') !== 'open') return;
      var url = preorderURL(lines(), form.dataset.shipBy);
      if (url) root.location.assign(url);
    });
    render();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { preorderURL: preorderURL };
  else init(root.document);
})(typeof window !== 'undefined' ? window : globalThis);

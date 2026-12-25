/* Loaded in <head>. /shop?presale=preview shows the pre-sale page while it is
   closed, with checkout disabled. It never opens sales. */
(function () {
  var root = document.documentElement;
  if (root.getAttribute('data-presale') !== 'open' &&
      /[?&]presale=preview(&|$)/.test(location.search)) {
    root.setAttribute('data-presale', 'open');
    root.setAttribute('data-presale-preview', '');
  }
})();

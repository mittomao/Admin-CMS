(function () {
  var scriptEl = document.currentScript;
  var gaId = scriptEl ? scriptEl.getAttribute('data-ga-id') : '';
  if (!gaId) return;
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', gaId);
})();

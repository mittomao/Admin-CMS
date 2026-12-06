(function () {
  var btn = document.getElementById('mobileSiteMenuBtn');
  var nav = document.getElementById('mobileSiteNav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var isHidden = nav.classList.toggle('hidden');
      btn.setAttribute('aria-expanded', String(!isHidden));
    });
  }
})();

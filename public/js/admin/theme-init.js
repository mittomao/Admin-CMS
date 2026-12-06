(function () {
  var theme = localStorage.getItem('tablerTheme');
  if (!theme) {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-bs-theme', theme);
  document.documentElement.classList.toggle('dark', theme === 'dark');
})();

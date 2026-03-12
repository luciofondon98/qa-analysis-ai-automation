// Oculta el banner principal de la pagina
(function() {
  var banners = document.querySelectorAll('[class*="banner"], [class*="hero"], [class*="carousel"], [class*="slider"]');
  banners.forEach(function(el) {
    el.style.display = 'none';
  });
})();

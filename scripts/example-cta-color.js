// Cambia el color de todos los botones CTA a naranja Falabella
(function() {
  const buttons = document.querySelectorAll('button, [role="button"], .btn, a.button');
  buttons.forEach(function(btn) {
    btn.style.backgroundColor = '#FF6B00';
    btn.style.color = '#FFFFFF';
    btn.style.borderColor = '#FF6B00';
  });
})();

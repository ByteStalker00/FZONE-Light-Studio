/* ---------- sfondo acquario: pesci animati ---------- */
  (function(){
    const layer = document.querySelector('.aquarium-life');
    if (!layer) return;

    // Rispetta chi ha chiesto meno animazioni (il layer e' nascosto via CSS).
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const FISH_SVG =
      '<svg viewBox="0 0 100 60" aria-hidden="true" focusable="false">' +
        '<path fill="currentColor" d="M92 30c0 9-11 16-25 16-8 0-15-3-22-8l-12 8 3-16-3-16 12 8c7-5 14-8 22-8 14 0 25 7 25 16z"/>' +
        '<path fill="currentColor" opacity=".65" d="M52 14c5-7 12-8 20-4-4 3-8 5-13 6z"/>' +
        '<circle cx="83" cy="26" r="2.6" fill="#081018"/>' +
      '</svg>';

    const COLORS = ['#7cc4ff','#4fa3ff','#6fe3c1','#ffb36b','#b48cff','#ff8fa3','#9fd8ff'];
    const small = window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
    const count = small ? 6 : 10;

    for (let i = 0; i < count; i++){
      const fish = document.createElement('div');
      const leftToRight = i % 2 === 0;
      fish.className = 'fish' + (leftToRight ? '' : ' rev');
      fish.style.setProperty('--size', Math.round((small ? 16 : 20) + Math.random() * (small ? 34 : 42)) + 'px');
      fish.style.setProperty('--top', (5 + Math.random() * 82).toFixed(1) + '%');
      fish.style.setProperty('--dur', Math.round(38 + Math.random() * 55) + 's');
      fish.style.setProperty('--delay', (-Math.random() * 90).toFixed(1) + 's');
      fish.style.setProperty('--opacity', (0.09 + Math.random() * 0.15).toFixed(2));
      fish.style.setProperty('--flip', leftToRight ? '1' : '-1');
      fish.style.setProperty('--bobdur', Math.round(6 + Math.random() * 7) + 's');
      fish.style.setProperty('--wagdur', (1.8 + Math.random() * 1.8).toFixed(1) + 's');
      fish.style.setProperty('--fish-color', COLORS[i % COLORS.length]);
      fish.innerHTML = '<span class="fish-swim"><span class="fish-flip">' + FISH_SVG + '</span></span>';
      layer.appendChild(fish);
    }
  })();

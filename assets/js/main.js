/* ---------- professional debugger: scrive errori/avvisi/eventi in log.txt ---------- */
  const LOG_QUEUE = [];
  const DEBUG_MODE = false;
  // Il collector /log esiste solo nel launcher locale (porta 8701): su GitHub Pages
  // evitiamo richieste POST inutili che finirebbero in 404/405.
  const HAS_LOG_ENDPOINT = /^https?:$/.test(location.protocol) &&
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  function logLine(level, msg){
    let line;
    try { line = '[' + new Date().toLocaleTimeString() + '] ' + level + ': ' + String(msg).slice(0,1500); } catch(e){ return; }
    try {
      LOG_QUEUE.push(line);
      if (LOG_QUEUE.length > 200) LOG_QUEUE.shift();
    } catch(e){}
    try { if (DEBUG_MODE) console.log(level, msg); } catch(e){}
    if (!HAS_LOG_ENDPOINT) return;
    try { fetch('/log', { method:'POST', body: line, keepalive:true }).catch(function(){}); } catch(e){}
  }
  function flushLog(){
    let body;
    try { body = LOG_QUEUE.join('\n'); } catch(e){ return; }
    if (!body || !HAS_LOG_ENDPOINT) return;
    LOG_QUEUE.length = 0;
    try {
      if (navigator.sendBeacon) navigator.sendBeacon('/log', new Blob([body], {type:'text/plain'}));
      else { const x = new XMLHttpRequest(); x.open('POST','/log',false); x.send(body); }
    } catch(e){}
  }
  window.addEventListener('error', function(ev){
    const ctx = ' @ ' + (ev.filename || '') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0);
    const stack = ev.error && ev.error.stack ? ' | ' + ev.error.stack : '';
    logLine('error', (ev.message || 'Errore') + ctx + stack);
  });
  window.addEventListener('unhandledrejection', function(ev){
    const r = ev.reason;
    const msg = r && (r.stack || r.message) ? (r.stack || r.message) : String(r);
    logLine('error', 'Promise rifiutata: ' + msg);
  });
  window.addEventListener('pagehide', flushLog);
  window.addEventListener('beforeunload', flushLog);

  /* ---------- riferimenti DOM ---------- */
  const ROWS = document.getElementById('rows');
  const HEX = document.getElementById('hex');
  const QRBOX = document.getElementById('qrcode');
  const INFO = document.getElementById('info');
  const CRC = document.getElementById('crc');
  const STATUS = document.getElementById('status');
  const TIMELINE = document.getElementById('timeline');
  const FASCE = document.getElementById('fasce');
  const MOON = document.getElementById('moon');
  const MOONVAL = document.getElementById('moonVal');
  const SUN_LAT = document.getElementById('sunLat');
  const SUN_LON = document.getElementById('sunLon');
  const SUN_DATE = document.getElementById('sunDate');
  const SUN_INFO = document.getElementById('sunInfo');

  const COL = { W:'#ffffff', R:'#e5534b', G:'#3fb950', B:'#58a6ff' };
  const KEYS = ['w','r','g','b'];
  const STORE_KEY = 'fzone-light-studio:config:v1';

  let lastHex = '';
  let lastSun = null;
  let currentPreset = 'sunMoon';

  /* ---------- utilities ---------- */
  const pad2 = n => String(n).padStart(2, '0');
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  function toInt(v, def){
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : (def === undefined ? 0 : def);
  }
  /* 1-3% e' la zona in cui alcuni driver LED sfarfallano: la portiamo al
     minimo stabile del 4% (0 resta spento). */
  function pwmSafe(v){
    v = clamp(Math.round(toInt(v, 0)), 0, 100);
    return (v >= 1 && v <= 3) ? 4 : v;
  }
  function sanitizeSlot(s){
    s = s || {};
    return {
      h: clamp(Math.round(toInt(s.h, 0)), 0, 23),
      m: clamp(Math.round(toInt(s.m, 0)), 0, 59),
      w: pwmSafe(s.w), r: pwmSafe(s.r), g: pwmSafe(s.g), b: pwmSafe(s.b)
    };
  }
  function safeSlots(slots){ return (slots || []).map(sanitizeSlot); }
  function slotLabel(s){ return pad2(s.h) + ':' + pad2(s.m); }

  /* Una fascia "luna" e' blu-only e notturna (18:00-05:59) oppure ha gia'
     un livello blu > 0. Cosi' lo slider non accende mai il blu di giorno. */
  function isMoonSlot(s){
    if (s.w !== 0 || s.r !== 0 || s.g !== 0) return false;
    return s.b > 0 || s.h >= 18 || s.h < 6;
  }

  /* ---------- tabelle ---------- */
  function addRow(entry){
    const s = sanitizeSlot(entry);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="mini" style="color:#8b949e;">${ROWS.children.length + 1}</td>
      <td><input type="time" class="time" value="${slotLabel(s)}" step="60" aria-label="${t('colTime')}" data-i18n-aria="colTime"></td>
      <td><input type="number" class="num" data-k="w" min="0" max="100" step="1" value="${s.w}" aria-label="${t('colWhite')}" data-i18n-aria="colWhite"></td>
      <td><input type="number" class="num" data-k="r" min="0" max="100" step="1" value="${s.r}" aria-label="${t('colRed')}" data-i18n-aria="colRed"></td>
      <td><input type="number" class="num" data-k="g" min="0" max="100" step="1" value="${s.g}" aria-label="${t('colGreen')}" data-i18n-aria="colGreen"></td>
      <td><input type="number" class="num" data-k="b" min="0" max="100" step="1" value="${s.b}" aria-label="${t('colBlue')}" data-i18n-aria="colBlue"></td>
      <td><span class="mix-cells">
        <span class="mcell" data-c="w" data-color="#f4f7fb" title="W: ${s.w}%"></span>
        <span class="mcell" data-c="r" data-color="#e5534b" title="R: ${s.r}%"></span>
        <span class="mcell" data-c="g" data-color="#3fb950" title="G: ${s.g}%"></span>
        <span class="mcell" data-c="b" data-color="#58a6ff" title="B: ${s.b}%"></span>
      </span></td>`;
    ROWS.appendChild(tr);
    refreshMix(tr);
    tr.querySelectorAll('.num').forEach(i => {
      i.addEventListener('input', () => {
        refreshMix(tr);
        clearPresetSelection();
        gen();
      });
      // Al blur normalizziamo i valori: range 0-100 e protezione PWM 1-3% -> 4%.
      i.addEventListener('change', () => {
        i.value = pwmSafe(i.value);
        refreshMix(tr);
        gen();
      });
    });
    tr.querySelector('.time').addEventListener('input', () => {
      clearPresetSelection();
      gen();
    });
  }
  function readRows(){
    return [...ROWS.children].map(tr => {
      const [h, m] = (tr.querySelector('.time').value || '00:00').split(':').map(Number);
      const nums = {};
      tr.querySelectorAll('.num').forEach(n => nums[n.dataset.k] = toInt(n.value));
      return {
        h: Number.isFinite(h) ? h : 0,
        m: Number.isFinite(m) ? m : 0,
        w: nums.w, r: nums.r, g: nums.g, b: nums.b
      };
    });
  }
  function refreshMix(tr){
    tr.querySelectorAll('.mcell').forEach(m => {
      const v = toInt(tr.querySelector('.num[data-k="' + m.dataset.c + '"]').value);
      // Colore esatto del canale (sempre visibile)
      m.style.background = m.dataset.color;
      // Livello di opacità in base alla percentuale (0% = 30% opaco, 100% = 100% opaco)
      m.style.opacity = 0.30 + 0.70 * (clamp(v, 0, 100) / 100);
      m.title = m.dataset.c.toUpperCase() + ': ' + v + '%';
      m.innerHTML = '';
    });
  }

  /* ---------- encode / decode ---------- */
  function encodeConfig(slots){
    if (!slots || !slots.length) return '';
    const full = safeSlots(slots).slice(0, 6);
    while (full.length < 6) full.push({ h:0, m:0, w:0, r:0, g:0, b:0 });
    const bytes = [0x55, 0xAA, 0x06, 0x00, 0x3E, 0x04, 0x01];
    for (const s of full){
      bytes.push(s.h & 0xFF, s.m & 0xFF, s.w & 0xFF, s.g & 0xFF, s.b & 0xFF, s.r & 0xFF, 0,0,0,0);
    }
    let crc = 0;
    for (const b of bytes) crc = (crc + b) & 0xFF;
    bytes.push(crc);
    return 'smartaqua_brite' + bytes.map(b => b.toString(16).padStart(2,'0')).join('');
  }
  function decodeConfig(hex){
    hex = String(hex || '').trim().replace(/^smartaqua_brite/i, '').replace(/\s+/g, '');
    if (!/^[0-9a-fA-F]+$/.test(hex)) throw new Error(t('invHex'));
    if (hex.length % 2) throw new Error(t('invHex'));
    const bytes = hex.match(/.{2}/g).map(x => parseInt(x, 16));
    if (bytes.length !== 68) throw new Error(t('lenHex', {n:bytes.length}));
    const sum = bytes.slice(0, -1).reduce((a,x) => a+x, 0) & 0xFF;
    if (sum !== bytes[bytes.length-1])
      throw new Error(t('crcErr', {exp:sum.toString(16).padStart(2,'0'), got:bytes[bytes.length-1].toString(16).padStart(2,'0')}));
    if (bytes[0] !== 0x55 || bytes[1] !== 0xAA) throw new Error(t('hdrErr'));
    const slots = [0,1,2,3,4,5].map(i => {
      const off = 7 + i*10;
      const s = { h:bytes[off], m:bytes[off+1], w:bytes[off+2], g:bytes[off+3], b:bytes[off+4], r:bytes[off+5] };
      if (s.h > 23 || s.m > 59) throw new Error(t('slotErr', {n:i+1}));
      return s;
    });
    return { h:bytes[2], m:bytes[3], l:bytes[4], t:bytes[5], s:bytes[6], slots, crc: bytes[bytes.length-1] };
  }

  /* ---------- validazione ---------- */
  function validate(slots){
    const warnings = [];
    if (slots.length < 6) warnings.push(t('wEmpty', {n:6-slots.length}));
    const times = slots.map(s => s.h*60 + s.m);
    for (let i = 1; i < slots.length; i++)
      if (times[i] <= times[i-1]) warnings.push(t('wOrder', {n:i+1}));
    const used = new Set();
    for (const s of slots){
      const k = s.h + ':' + s.m;
      if (used.has(k)) warnings.push(t('wDup', {t:slotLabel(s)}));
      used.add(k);
    }
    slots.forEach((s, idx) => {
      const label = slotLabel(s);
      if (s.h < 0 || s.h > 23 || s.m < 0 || s.m > 59)
        warnings.push(t('wTime', {n:idx+1}));
      const outOfRange = KEYS.filter(k => s[k] < 0 || s[k] > 100);
      if (outOfRange.length)
        warnings.push(t('wRange', {t:label}) + ' (' + outOfRange.map(k => k.toUpperCase()).join(', ') + ')');
      const flicker = KEYS.filter(k => s[k] >= 1 && s[k] <= 3);
      if (flicker.length)
        warnings.push(t('wFlicker', {t:label, c:flicker.map(k => k.toUpperCase()).join(', ')}));
    });
    return warnings;
  }

  /* ---------- autosalvataggio ---------- */
  function saveState(){
    try {
      const slots = readRows();
      if (!slots.length) return;
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: 1, preset: currentPreset, slots, moon: toInt(MOON.value, 0)
      }));
    } catch(e){}
  }
  function loadState(){
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !Array.isArray(d.slots) || !d.slots.length) return null;
      return {
        preset: PRESETS[d.preset] ? d.preset : null,
        slots: d.slots.slice(0, 6),
        moon: toInt(d.moon, 4)
      };
    } catch(e){ return null; }
  }

  /* ---------- main ---------- */
  function gen(){
    const slots = readRows();
    const visual = safeSlots(slots);
    const hex = encodeConfig(visual);
    lastHex = hex;
    HEX.textContent = hex;
    CRC.textContent = 'CRC: 0x' + (hex ? hex.slice(-2).toUpperCase() : '—');
    const warnings = validate(slots);
    INFO.textContent = t('info', {n:slots.length, b:hex ? 68 : 0});

    STATUS.innerHTML = '';
    const chip = document.createElement('span');
    chip.className = warnings.length ? 'chip warn' : 'chip ok';
    chip.textContent = warnings.length ? t('warn', {n:warnings.length}) : t('ok');
    if (warnings.length) chip.title = warnings.join('\n');
    STATUS.appendChild(chip);

    drawQR(hex);
    drawTimeline(visual);
    drawFasce(visual);
    if (lastSun) showSunInfo(lastSun);
    saveState();
  }

  function drawFasce(slots){
    if (!slots.length) { FASCE.textContent = ''; return; }
    const list = slots.map(s => ({ min: s.h*60+s.m, txt: slotLabel(s), w:s.w, r:s.r, g:s.g, b:s.b })).sort((a,b) => a.min - b.min);
    const parts = [];
    for (let i = 0; i < list.length; i++){
      const s = list[i];
      const next = list[(i + 1) % list.length];
      const wrap = i === list.length - 1;
      parts.push(
        `<div class="fline"><span class="frange"><b>${s.txt} – ${next.txt}</b>${wrap ? ` <span class="fnight">${t('nightSlot')}</span>` : ''}</span>` +
        `<span class="fch"><span class="fw">W${s.w}</span><span class="fr">R${s.r}</span><span class="fg">G${s.g}</span><span class="fb">B${s.b}</span></span></div>`
      );
    }
    FASCE.innerHTML = parts.join('');
  }

  function drawTimeline(slots){
    drawChart(slots, null);
    TIMELINE._slots = slots;
  }

  TIMELINE.addEventListener('mousemove', e => {
    const rect = TIMELINE.getBoundingClientRect();
    if (!rect.width) return;
    const min = Math.max(0, Math.min(1440, ((e.clientX - rect.left) / rect.width) * 1440));
    drawChart(TIMELINE._slots || [], min);
  });
  TIMELINE.addEventListener('mouseleave', () => drawChart(TIMELINE._slots || [], null));

  function drawChart(slots, hoverMin){
    if (!slots.length){ TIMELINE.getContext('2d').clearRect(0,0,TIMELINE.width,TIMELINE.height); return; }
    const dpr = window.devicePixelRatio || 1;
    const W = TIMELINE.clientWidth || 600, H = 165;
    TIMELINE.width = W*dpr; TIMELINE.height = H*dpr;
    TIMELINE.style.height = H+'px';
    const ctx = TIMELINE.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);

    const padL = 32, padR = 10, padT = 10, padB = 34;
    const cw = W - padL - padR, ch = H - padT - padB;

    // BUGFIX: precedenza degli operatori: (a.h*60+a.m) - (b.h*60+b.m)
    const sorted = slots.slice().sort((a,b) => (a.h*60+a.m) - (b.h*60+b.m));
    const times = sorted.map(s => s.h*60+s.m);
    const n = sorted.length;

    const X = min => padL + (min/1440)*cw;
    const Y = v => padT + ch - (v/100)*ch;

    function valAt(min, key){
      if (!n) return 0;
      let i = 0;
      while (i < n && min > times[i]) i++;
      const prev = (i - 1 + n) % n;
      const next = i % n;
      let t0 = times[prev], t1 = times[next];
      if (t1 <= t0) t1 += 1440;
      let x = min;
      if (x < t0) x += 1440;
      if (t1 === t0) return sorted[prev][key];
      const f = (x - t0) / (t1 - t0);
      return sorted[prev][key] + (sorted[next][key] - sorted[prev][key]) * f;
    }

    // banda del fotoperiodo: dal primo all'ultimo slot attivo
    const act = sorted.filter(s => s.w || s.r || s.g || s.b);
    if (act.length){
      const rise = act[0].h*60 + act[0].m;
      const set  = act[act.length-1].h*60 + act[act.length-1].m;
      ctx.fillStyle = 'rgba(255,190,110,0.05)';
      if (set > rise){
        ctx.fillRect(X(rise), padT, Math.max(X(set)-X(rise), 1), ch);
      } else if (set < rise){
        // fotoperiodo a cavallo della mezzanotte
        ctx.fillRect(X(rise), padT, Math.max(W-padR-X(rise), 1), ch);
        ctx.fillRect(padL, padT, Math.max(X(set)-padL, 1), ch);
      }
    }

    // griglia orizzontale 0..100%
    ctx.font = '9px Consolas, monospace';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let v = 0; v <= 100; v += 25){
      const y = Y(v);
      ctx.strokeStyle = 'rgba(72,79,88,0.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W-padR, y); ctx.stroke();
      ctx.fillStyle = '#6e7681';
      ctx.fillText(v + '%', padL - 4, y);
    }

    // griglia verticale ogni ora (etichetta ogni 3h)
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let h = 0; h <= 24; h++){
      const x = X(h*60);
      ctx.strokeStyle = (h % 3 === 0) ? 'rgba(72,79,88,0.32)' : 'rgba(72,79,88,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ch); ctx.stroke();
      if (h % 3 === 0){
        ctx.fillStyle = '#6e7681';
        ctx.fillText(String(h).padStart(2,'0'), x, padT + ch + 3);
      }
    }

    // linee canali, campionate ogni minuto (precisione massima)
    KEYS.forEach(key => {
      const color = COL[key.toUpperCase()];
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let m = 0; m <= 1440; m++){
        const x = X(m), y = Y(clamp(valAt(m, key), 0, 100));
        m === 0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
      }
      ctx.stroke();
    });

    // pallini sulle fasce
    for (const s of sorted){
      const x = X(s.h*60 + s.m);
      KEYS.forEach(key => {
        ctx.beginPath();
        ctx.arc(x, Y(clamp(s[key], 0, 100)), 3.2, 0, Math.PI*2);
        ctx.fillStyle = COL[key.toUpperCase()]; ctx.fill();
        ctx.strokeStyle = '#0b1119'; ctx.lineWidth = 1.5; ctx.stroke();
      });
    }

    // etichette HH:MM delle fasce (sfalsate quando sono ravvicinate)
    ctx.font = '9px Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#8b949e';
    let lastLabelX = -Infinity, altLabel = false;
    for (const s of sorted){
      const lx = X(s.h*60 + s.m);
      if (lx - lastLabelX < 38) altLabel = !altLabel; else altLabel = false;
      ctx.fillText(slotLabel(s), lx, padT + ch + 14 + (altLabel ? 10 : 0));
      lastLabelX = lx;
    }

    // hover: righello verticale + tooltip con valori esatti
    if (hoverMin != null){
      const x = X(hoverMin);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([3,3]);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ch); ctx.stroke();
      ctx.setLineDash([]);

      const hh = Math.floor(hoverMin/60), mm = Math.floor(hoverMin % 60);
      const lines = [
        String(hh).padStart(2,'0') + ':' + String(mm).padStart(2,'0'),
        ...KEYS.map(k => k.toUpperCase() + ': ' + Math.round(valAt(hoverMin, k)) + '%')
      ];
      ctx.font = '10px Consolas, monospace';
      const tw = Math.max(...lines.map(l => ctx.measureText(l).width));
      const bw = tw + 16, bh = lines.length * 15 + 10;
      let bx = x + 10, by = padT;
      if (bx + bw > W - padR) bx = x - 10 - bw;
      if (by + bh > H - padB) by = H - padB - bh;
      ctx.fillStyle = 'rgba(11,17,25,0.92)';
      ctx.strokeStyle = 'rgba(139,148,158,0.6)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 6); else ctx.rect(bx, by, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let ty = by + 10;
      for (let i = 0; i < lines.length; i++){
        ctx.fillStyle = i === 0 ? '#e6edf3' : COL[KEYS[i-1].toUpperCase()];
        ctx.fillText(lines[i], bx + 8, ty);
        ty += 15;
      }
    }
  }

  function drawQR(text){
    QRBOX.innerHTML = '';
    if (!text) return;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const svg = qr.createSvgTag({ scalable: true, cellSize: 2, margin: 1 });
      const tmp = document.createElement('div');
      tmp.innerHTML = svg;
      QRBOX.appendChild(tmp.firstChild);
      const svgElem = QRBOX.querySelector('svg');
      if (svgElem) {
        svgElem.style.maxWidth = '300px';
        svgElem.style.maxHeight = '300px';
      }
    } catch(e) {
      logLine('error', 'Generazione QR fallita: ' + e.message);
    }
  }

  function toPng(){
    if (!lastHex) return alert(t('genFirst'));
    try {
      const canvas = document.createElement('canvas');
      const qr = qrcode(0, 'M');
      qr.addData(lastHex); qr.make();
      const sz = qr.getModuleCount(), scale = 8, pad = 8;
      canvas.width = (sz+pad*2)*scale; canvas.height = (sz+pad*2)*scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle = '#000';
      for (let r=0;r<sz;r++) for (let c=0;c<sz;c++)
        if (qr.isDark(r,c)) ctx.fillRect((c+pad)*scale,(r+pad)*scale,scale,scale);
      const a = document.createElement('a');
      a.download = 'fzone_qr.png'; a.href = canvas.toDataURL('image/png'); a.click();
      logLine('info', 'QR PNG scaricato');
    } catch(e) {
      logLine('error', 'Download QR fallito: ' + e.message);
    }
  }

  function copyText(text){
    if (navigator.clipboard && window.isSecureContext){
      return navigator.clipboard.writeText(text);
    }
    // Fallback per file:// o browser senza Clipboard API
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('execCommand copy failed'));
      } catch(e){ reject(e); }
    });
  }

  function copyHex(){
    if (!lastHex) return alert(t('genFirst'));
    copyText(lastHex).then(() => {
      logLine('info', 'Hex copiato negli appunti');
      const b = document.getElementById('copy');
      if (!b) return;
      b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/></svg> <span>${t('copied')}</span>`;
      setTimeout(() => {
        b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/></svg> <span>${t('copyHex')}</span>`;
      }, 1400);
    }).catch(err => {
      logLine('warn', 'Copia fallita: ' + (err && err.message ? err.message : err));
      alert(t('copyFail'));
    });
  }

  function fillSlots(slots){
    const safe = safeSlots(slots).slice(0, 6);
    ROWS.innerHTML = '';
    safe.forEach(s => addRow(s));
    const moonSlots = safe.filter(isMoonSlot);
    const maxMoon = toInt(MOON.max, 30) || 30;
    const v = moonSlots.length ? clamp(Math.max(...moonSlots.map(s => s.b)), 0, maxMoon) : 0;
    MOON.value = v;
    MOONVAL.textContent = v;
    syncMoonTrack();
    gen();
  }

  function setActivePreset(id){
    currentPreset = (id && PRESETS[id]) ? id : null;
    document.querySelectorAll('.preset').forEach(x => {
      x.classList.toggle('active', !!currentPreset && x.dataset.name === currentPreset);
    });
  }
  function clearPresetSelection(){ setActivePreset(null); }

  function buildPresetButtons(){
    const box = document.getElementById('presets');
    box.innerHTML = '';
    PRESET_ORDER.forEach(id => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset';
      b.dataset.name = id;
      b.title = tps(id);
      b.innerHTML = (ICONS[id] || '') + tps(id);
      b.addEventListener('click', () => {
        setActivePreset(id);
        logLine('info', 'Profilo selezionato: ' + id);
        fillSlots(PRESETS[id]);
      });
      box.appendChild(b);
    });
    setActivePreset(currentPreset);
  }

  function applyMoon(v){
    v = pwmSafe(v);
    [...ROWS.children].forEach(tr => {
      const n = {};
      tr.querySelectorAll('.num').forEach(x => n[x.dataset.k] = toInt(x.value));
      if (isMoonSlot(n)){
        tr.querySelector('.num[data-k="b"]').value = v;
        refreshMix(tr);
      }
    });
    gen();
  }

  function syncMoonTrack(){
    const v = toInt(MOON.value), min = toInt(MOON.min), max = toInt(MOON.max, 30) || 30;
    const pct = Math.round((v - min) / (max - min) * 100);
    MOON.style.background = `linear-gradient(90deg,#1d4ed8 ${pct}%,#2a3b52 ${pct}%)`;
  }

  MOON.addEventListener('input', () => {
    const v = pwmSafe(MOON.value);
    if (String(v) !== MOON.value) MOON.value = v;
    MOONVAL.textContent = v;
    syncMoonTrack();
    clearPresetSelection();
    applyMoon(v);
  });

  /* ---------- events ---------- */
  document.getElementById('gen').addEventListener('click', gen);
  document.getElementById('gen').addEventListener('click', () => {
    const warnings = validate(readRows());
    if (warnings.length) warnings.forEach(w => logLine('warn', 'Validazione: ' + w));
    else logLine('info', 'Update QR: profilo valido');
  });
  document.getElementById('dl').addEventListener('click', toPng);
  document.getElementById('copy').addEventListener('click', copyHex);
  document.getElementById('addRow').addEventListener('click', () => {
    if (ROWS.children.length >= 6) return alert(t('maxSlots'));
    clearPresetSelection();
    addRow({ time:'12:00', h:12, m:0, w:0, r:0, g:0, b:0 }); gen();
  });
  document.getElementById('delRow').addEventListener('click', () => {
    if (ROWS.children.length > 1){ clearPresetSelection(); ROWS.lastElementChild.remove(); gen(); }
  });
  document.getElementById('sortBtn').addEventListener('click', () => {
    const slots = readRows().sort((a,b) => (a.h*60+a.m) - (b.h*60+b.m));
    clearPresetSelection();
    fillSlots(slots);
  });
  document.getElementById('resetBtn').addEventListener('click', () => {
    logLine('info', 'Ripristino profilo predefinito');
    lastSun = null;
    SUN_INFO.textContent = '';
    setActivePreset('sunMoon');
    fillSlots(PRESETS.sunMoon);
  });
  document.getElementById('impBtn').addEventListener('click', () => {
    try {
      const d = decodeConfig(document.getElementById('inHex').value);
      clearPresetSelection();
      logLine('info', 'Import hex: ' + d.slots.length + ' slot decodificati');
      fillSlots(d.slots);
      document.getElementById('inHex').value = '';
    } catch (e) {
      logLine('warn', 'Import hex fallito: ' + e.message);
      alert(t('decodeErr') + e.message);
    }
  });
  document.getElementById('inHex').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('impBtn').click();
  });

  window.addEventListener('resize', () => drawTimeline(safeSlots(readRows())));

  /* ---------- sole: alba/tramonto dalla posizione ---------- */
  function localDateString(d){
    return d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate());
  }
  function dateFromInput(input){
    const v = input.value;
    if (v){
      const p = v.split('-').map(Number);
      if (p.length === 3 && p.every(Number.isFinite)) return new Date(p[0], p[1]-1, p[2]);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  SUN_DATE.value = localDateString(new Date());

  function calcSunHours(date, lat, lng){
    const rad = Math.PI/180;
    const d = date.getDate(), m = date.getMonth()+1, y = date.getFullYear();
    const N1 = Math.floor(275*m/9), N2 = Math.floor((m+9)/12), N3 = (1+Math.floor((y-4*Math.floor(y/4)+2)/3));
    const N = N1 - N2*N3 + d - 30;
    const lngHour = lng/15;
    const tRise = N + ((6 - lngHour)/24);
    const tSet  = N + ((18 - lngHour)/24);
    const zenith = 90.833;
    // Fuso orario della data scelta (gestisce anche il cambio ora legale).
    const tz = -date.getTimezoneOffset()/60;

    function hourOf(t, rising){
      const M = 0.9856*t - 3.289;
      let L = M + 1.916*Math.sin(rad*M) + 0.020*Math.sin(rad*2*M) + 282.634;
      L = ((L%360)+360)%360;
      let RA = Math.atan(0.91764*Math.tan(rad*L))/rad;
      RA = ((RA%360)+360)%360;
      RA += (Math.floor(L/90)*90 - Math.floor(RA/90)*90);
      RA /= 15;
      const sinDec = 0.39782*Math.sin(rad*L);
      const cosDec = Math.cos(Math.asin(sinDec));
      const cosH = (Math.cos(rad*zenith) - sinDec*Math.sin(rad*lat)) / (cosDec*Math.cos(rad*lat));
      if (!Number.isFinite(cosH) || cosH > 1 || cosH < -1) return null;
      const H = (rising ? 360 - Math.acos(cosH)/rad : Math.acos(cosH)/rad)/15;
      const T = H + RA - 0.06571*t - 6.622;
      const UT = ((T - lngHour)%24 + 24)%24;
      return ((UT + tz)%24 + 24)%24;
    }
    return { sunrise: hourOf(tRise, true), sunset: hourOf(tSet, false) };
  }

  function sunToSlots(sun){
    const moon = pwmSafe(toInt(MOON.value, 4));
    const sr = Math.round(sun.sunrise*60), ss = Math.round(sun.sunset*60);
    const dayLen = Math.max(0, ss - sr);
    const mk = (min, w,r,g,b) => {
      let total = Math.round(min);
      if (total < 0) total = 0;
      if (total > 1439) total = 1439;
      return { h: Math.floor(total/60), m: total % 60, w:pwmSafe(w), r:pwmSafe(r), g:pwmSafe(g), b:pwmSafe(b) };
    };
    return [
      mk(Math.max(0, sr - 60), 0,0,0,moon),
      mk(sr, 22,18,12,8),
      mk(sr + dayLen/3, 80,42,18,48),
      mk(sr + dayLen/2, 92,48,20,62),
      mk(ss, 55,36,16,6),
      mk(Math.min(1439, ss + 60), 0,0,0,moon)
    ];
  }

  function fmtHM(hours){
    let total = Math.round((((hours % 24) + 24) % 24) * 60);
    if (total >= 1440) total = 1439;
    return pad2(Math.floor(total/60)) + ':' + pad2(total % 60);
  }
  function showSunInfo(sun){
    SUN_INFO.textContent = t('sunInfo', {rise:fmtHM(sun.sunrise), set:fmtHM(sun.sunset)});
  }

  document.getElementById('sunGo').addEventListener('click', () => {
    const lat = parseFloat(SUN_LAT.value), lng = parseFloat(SUN_LON.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)){ SUN_INFO.textContent = t('sunNoPos'); return; }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180){ SUN_INFO.textContent = t('sunRange'); return; }
    const sun = calcSunHours(dateFromInput(SUN_DATE), lat, lng);
    if (sun.sunrise == null || sun.sunset == null){ SUN_INFO.textContent = t('sunPolar'); return; }
    lastSun = sun;
    clearPresetSelection();
    logLine('info', 'Sincronizzazione sole: lat=' + lat + ' lng=' + lng + ' (alba ' + sun.sunrise.toFixed(2) + 'h, tramonto ' + sun.sunset.toFixed(2) + 'h)');
    fillSlots(sunToSlots(sun));
    showSunInfo(sun);
  });

  document.getElementById('locBtn').addEventListener('click', () => {
    if (!navigator.geolocation){ SUN_INFO.textContent = t('sunGeoErr'); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      SUN_LAT.value = pos.coords.latitude.toFixed(4);
      SUN_LON.value = pos.coords.longitude.toFixed(4);
      document.getElementById('sunGo').click();
    }, () => { SUN_INFO.textContent = t('sunGeoErr'); }, { timeout: 10000 });
  });

  /* ---------- avvio ---------- */
  applyLang();
  const savedState = loadState();
  if (savedState){
    setActivePreset(savedState.preset);
    fillSlots(savedState.slots);
    MOON.value = clamp(pwmSafe(savedState.moon), 0, toInt(MOON.max, 30) || 30);
    MOONVAL.textContent = MOON.value;
    syncMoonTrack();
  } else {
    setActivePreset('sunMoon');
    fillSlots(PRESETS.sunMoon);
  }
  syncMoonTrack();
  logLine('info', 'FZONE Light Studio caricato correttamente');

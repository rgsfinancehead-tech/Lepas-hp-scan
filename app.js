// Lepas Hp Id - Scanner pengecekan unit (kamera HP -> Apps Script -> spreadsheet)
(function () {
  'use strict';
  const C = window.CekUnit;
  const CFG = window.LHP_CONFIG || {};
  const KEY = 'lhp:v1';
  const $ = function (id) { return document.getElementById(id); };

  // ---------- ikon (SVG buatan sendiri) ----------
  const IC = {
    logo: '<svg width="52" height="52" viewBox="0 0 52 52"><rect x="14" y="4" width="24" height="44" rx="6" fill="#0b5fff"/><rect x="17.5" y="10" width="17" height="27" rx="2" fill="#e3efff"/><rect x="18" y="22" width="16" height="2.6" rx="1.3" fill="#0b5fff"/><path d="M21 31l3.2 3.2L31 27" stroke="#0b5fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="26" cy="42.5" r="1.8" fill="#e3efff"/></svg>',
    mini: '<svg width="28" height="28" viewBox="0 0 52 52"><rect x="14" y="4" width="24" height="44" rx="6" fill="#0b5fff"/><rect x="17.5" y="10" width="17" height="27" rx="2" fill="#e3efff"/><path d="M21 28l3.2 3.2L31 24" stroke="#0b5fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cam: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 9v6M10 9v6M13 9v6M16 9v6" stroke-width="1.8"/></svg>',
    reload: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
    out: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="M16 8l4 4-4 4M20 12H9"/></svg>'
  };
  $('logoBig').innerHTML = IC.logo; $('logoMini').innerHTML = IC.mini; $('icoCam').innerHTML = IC.cam;
  $('btnReload').innerHTML = IC.reload; $('btnKeluar').innerHTML = IC.out;

  function h(tag, attrs) {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) e[k] = attrs[k];
    Array.prototype.slice.call(arguments, 2).forEach(function (c) {
      if (Array.isArray(c)) c.forEach(function (x) { e.append(x instanceof Node ? x : document.createTextNode(x == null ? '' : x)); });
      else e.append(c instanceof Node ? c : document.createTextNode(c == null ? '' : c));
    });
    return e;
  }
  function hariIni() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }

  // ---------- state ----------
  const S = { url: CFG.APPS_SCRIPT_URL || '', pin: '', nama: '', cabangList: [], cabang: '', tgl: hariIni(), units: [], scans: [], tab: 'belum', paused: false, busy: false, cekKel: true, kelOptions: [], view: 'scan' };
  function simpan() {
    try { localStorage.setItem(KEY, JSON.stringify({ url: S.url, pin: S.pin, nama: S.nama, cabang: S.cabang, tgl: S.tgl, scans: S.scans, cekKel: S.cekKel })); } catch (e) { /* diblokir */ }
  }
  function muat() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  // ---------- umpan balik ----------
  let audio;
  function nada(freqs) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      freqs.forEach(function (f, i) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = f; o.connect(g); g.connect(audio.destination);
        const t = audio.currentTime + i * 0.16; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        o.start(t); o.stop(t + 0.15);
      });
    } catch (e) { /* tanpa suara */ }
  }
  function getar(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* abaikan */ } }
  function toast(teks, kls) {
    const t = h('div', { className: 't ' + (kls || '') }, teks);
    $('toast').append(t); setTimeout(function () { t.remove(); }, 4200);
  }
  function status(teks, kls) {
    const s = $('status'); s.hidden = !teks; s.textContent = teks || ''; s.className = kls || '';
  }

  // ---------- API ----------
  async function api(action, data) {
    if (!S.url) throw new Error('Alamat Apps Script belum diisi');
    const ctl = new AbortController(); const to = setTimeout(function () { ctl.abort(); }, 45000);
    try {
      // teks biasa agar tidak memicu preflight CORS di Apps Script
      const r = await fetch(S.url, { method: 'POST', body: JSON.stringify(Object.assign({ token: S.pin, action: action }, data || {})), redirect: 'follow', signal: ctl.signal });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'Gagal');
      return j;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Server terlalu lama menjawab. Coba lagi.');
      if (e instanceof TypeError) throw new Error('Tidak bisa terhubung. Cek internet dan alamat Apps Script.');
      throw e;
    } finally { clearTimeout(to); }
  }

  // ---------- login ----------
  async function masuk() {
    const url = CFG.APPS_SCRIPT_URL || $('fUrl').value.trim();
    const nama = $('fNama').value.trim(), pin = $('fPin').value;
    $('errLogin').textContent = '';
    if (!url || !nama || !pin) { $('errLogin').textContent = 'Lengkapi nama dan kode akses' + (CFG.APPS_SCRIPT_URL ? '' : ' (dan alamat Apps Script)') + '.'; return; }
    S.url = url; S.nama = nama; S.pin = pin;
    $('btnLogin').disabled = true; $('btnLogin').textContent = 'Menghubungkan...';
    try {
      const j = await api('init');
      S.cabangList = j.cabang; S.kelOptions = j.kelOptions || [];
      simpan(); tampilMain();
    } catch (e) { $('errLogin').textContent = e.message; }
    $('btnLogin').disabled = false; $('btnLogin').textContent = 'Masuk';
  }

  function tampilMain() {
    $('login').hidden = true; $('main').hidden = false;
    if (window.LHP && window.LHP.siap) window.LHP.siap();
    $('tgl').value = S.tgl;
    const sel = $('cabang'); sel.textContent = '';
    S.cabangList.forEach(function (c) { sel.append(h('option', { value: c.nama }, c.nama + ' (' + c.delay + ')')); });
    if (!S.cabang || !S.cabangList.some(function (c) { return c.nama === S.cabang; })) {
      const ada = S.cabangList.filter(function (c) { return c.delay > 0; })[0] || S.cabangList[0];
      S.cabang = ada ? ada.nama : '';
      S.scans = [];
    }
    sel.value = S.cabang;
    muatUnit();
  }

  async function muatUnit() {
    if (!S.cabang) return;
    $('listBelum').textContent = ''; $('listBelum').append(h('div', { className: 'empty' }, 'Memuat daftar unit...'));
    try {
      const j = await api('list', { cabang: S.cabang });
      S.units = j.units;
      // buang scan yang unitnya sudah tidak Delay lagi (mis. dikonfirmasi petugas lain)
      S.scans.forEach(function (s) { if (s.unitId && !S.units.some(function (u) { return u.id === s.unitId; })) { s.unitId = ''; s.decision = ''; s.error = 'Unit sudah tidak Delay'; } });
      simpan(); render();
    } catch (e) { $('listBelum').textContent = ''; $('listBelum').append(h('div', { className: 'empty' }, e.message)); }
  }

  // ---------- logika scan ----------
  function dipakai() { const o = {}; S.scans.forEach(function (s) { if (s.unitId) o[s.unitId] = s; }); return o; }
  function pendingUnits() { const d = dipakai(); return S.units.filter(function (u) { return !d[u.id]; }); }
  function unitById(id) { return S.units.filter(function (u) { return u.id === id; })[0]; }
  function siapKel(s) { return !(S.cekKel && s.decision === 'Datang') || !!s.kel; }
  function siapScan(s) { return !!(s.unitId && s.decision && siapKel(s)); }
  function label(u) { return u.type + ' | ' + (u.imei || 'IMEI kosong'); }

  let lastCode = '', lastAt = 0, lastHint = 0;
  function handleCode(raw) {
    if (S.paused || S.busy) return;
    const d = C.digits(raw);
    const now = Date.now();
    if (d.length !== 15) {
      if (now - lastHint > 4000) { lastHint = now; status('Terbaca bukan IMEI 15 angka: ' + String(raw).slice(0, 24), 'mid'); }
      return;
    }
    if (d === lastCode && now - lastAt < 3500) return;
    lastCode = d; lastAt = now;
    if (S.scans.some(function (s) { return s.scan === d; })) { nada([300, 300]); getar([150, 80, 150]); status('IMEI ' + d + ' sudah discan tadi.', 'bad'); return; }
    if (!S.units.length) { status('Belum ada unit Delay di cabang ini.', 'bad'); return; }
    const r = C.classify(d, pendingUnits());
    const s = { scan: d, kind: r.kind, cands: r.candidates.map(function (u) { return u.id; }), unitId: r.unitId || '', decision: r.kind === 'cocok' ? 'Datang' : '', error: '' };
    S.scans.unshift(s); simpan();
    const u0 = r.candidates[0];
    api('scan', { cabang: S.cabang, scan: d, hasil: r.kind, unit: u0 && r.kind === 'cocok' ? u0.id : '', operator: S.nama }).catch(function () { /* log tambahan, boleh gagal */ });
    if (r.kind === 'cocok') {
      nada([880, 1175]); getar(60);
      const c = $('cam'); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
      status('COCOK: ' + label(u0), 'good');
      render();
      if (S.cekKel) bukaKel(s);
    } else {
      nada([260, 200, 260]); getar([120, 80, 120, 80, 120]);
      const pesan = { beda: 'IMEI BEDA dengan data pembelian', kembar: 'IMEI KEMBAR, pilih unit yang benar', tidak_ada: 'IMEI TIDAK ADA di data' };
      status(pesan[r.kind] + '. Pilih unit dan keputusan.', 'bad');
      render(); bukaPilih(s);
    }
  }

  // ---------- render ----------
  const NAMA_KIND = { cocok: 'Cocok', beda: 'IMEI beda', kembar: 'IMEI kembar', tidak_ada: 'Tidak ada' };
  function render() {
    const dp = dipakai();
    const selesai = S.scans.filter(siapScan);
    const total = S.units.length;
    const persen = total ? Math.round(selesai.length * 100 / (total || 1)) : 0;
    $('pgTeks').textContent = selesai.length + ' dari ' + total + ' unit dicek';
    $('pgPersen').textContent = persen + '%'; $('pgBar').style.width = persen + '%';
    const masalah = S.scans.filter(function (s) { return !siapScan(s); }).length;
    const kosong = S.units.filter(function (u) { return !C.digits(u.imei) && !dp[u.id]; }).length;
    const al = $('alerts'); al.textContent = '';
    if (!masalah && !kosong) al.append(h('span', { className: 'pill ok' }, 'Tidak ada peringatan'));
    if (masalah) al.append(h('span', { className: 'pill bad' }, masalah + ' scan perlu dicek'));
    if (kosong) al.append(h('span', { className: 'pill warn' }, kosong + ' unit tanpa IMEI'));
    al.append(h('span', { className: 'pill blue' }, 'Sisa ' + pendingUnits().length));

    $('cekKel').checked = S.cekKel;
    $('tabBelum').textContent = 'Belum dicek (' + pendingUnits().length + ')';
    $('tabHasil').textContent = 'Hasil scan (' + S.scans.length + ')';
    $('tabBelum').className = S.tab === 'belum' ? 'on' : ''; $('tabHasil').className = S.tab === 'hasil' ? 'on' : '';
    $('listBelum').hidden = S.tab !== 'belum'; $('listHasil').hidden = S.tab !== 'hasil';

    const lb = $('listBelum'); lb.textContent = '';
    if (!S.units.length) lb.append(h('div', { className: 'empty' }, 'Tidak ada unit Delay di cabang ' + S.cabang + '.'));
    S.units.forEach(function (u) {
      const s = dp[u.id]; let chip, kls = '', cl = '';
      if (s && s.decision === 'Return') { chip = 'Return'; cl = 'warn'; kls = 'warn'; }
      else if (s && s.decision) { chip = 'Datang'; cl = 'ok'; kls = 'ok'; }
      else if (s) { chip = 'Dicek'; cl = ''; }
      else if (!C.digits(u.imei)) { chip = 'IMEI kosong'; cl = 'warn'; kls = 'warn'; }
      else chip = 'Belum';
      lb.append(h('div', { className: 'item ' + kls },
        h('div', {}, h('h4', {}, u.type), h('small', {}, [u.kel ? 'Kel: ' + u.kel : '', u.imei ? 'IMEI ' + u.imei : 'IMEI kosong', u.tglBeli].filter(Boolean).join(' · ')), s ? h('small', { className: 'mono' }, '↳ ' + s.scan) : '', s && s.kel ? kelCatatan(s) : ''),
        h('span', { className: 'chip ' + cl }, chip)));
    });

    const lh = $('listHasil'); lh.textContent = '';
    if (!S.scans.length) lh.append(h('div', { className: 'empty' }, 'Belum ada scan. Tekan Mulai Scan.'));
    S.scans.forEach(function (s) {
      const u = s.unitId ? unitById(s.unitId) : null;
      const ok = s.kind === 'cocok';
      const seg = h('div', { className: 'seg' },
        h('button', { className: s.decision === 'Datang' ? 'on' : '', textContent: 'Datang', onclick: function () { s.decision = 'Datang'; simpan(); render(); } }),
        h('button', { className: s.decision === 'Return' ? 'on ret' : '', textContent: 'Return', onclick: function () { s.decision = 'Return'; simpan(); render(); } }));
      seg.style.display = u ? '' : 'none';
      lh.append(h('div', { className: 'item ' + (ok ? 'ok' : (s.unitId && s.decision ? 'warn' : 'bad')) },
        h('div', {},
          h('h4', { className: 'mono' }, s.scan),
          h('small', {}, u ? u.type + ' · ' + (u.imei || 'IMEI kosong') : 'Unit belum dipilih'),
          seg, u && s.decision === 'Datang' ? kelCatatan(s) : '', s.error ? h('div', { className: 'errline' }, s.error) : ''),
        h('div', { className: 'side' },
          h('span', { className: 'chip ' + (ok ? 'ok' : 'bad') }, NAMA_KIND[s.kind]),
          h('button', { className: 'btn small soft', textContent: u ? 'Ganti unit' : 'Pilih unit', onclick: function () { bukaPilih(s); } }),
          u && s.decision === 'Datang' && S.cekKel ? h('button', { className: 'btn small soft', textContent: s.kel ? 'Ubah kelengkapan' : 'Cek kelengkapan', onclick: function () { bukaKel(s); } }) : '',
          h('button', { className: 'btn small danger', textContent: 'Hapus', onclick: function () { S.scans.splice(S.scans.indexOf(s), 1); simpan(); render(); } }))));
    });

    $('btnKonfirmasi').disabled = !selesai.length || S.busy;
    $('btnKonfirmasi').textContent = selesai.length ? 'Konfirmasi ' + selesai.length + ' unit' : 'Konfirmasi';
    $('dockInfo').textContent = masalah ? masalah + ' scan belum siap, tidak ikut dikonfirmasi' : '';
  }

  // ---------- jendela pilih unit & konfirmasi ----------
  function tutup() { $('modal').hidden = true; S.paused = false; }
  function buka(node) { const sh = $('sheet'); sh.textContent = ''; sh.append(node); $('modal').hidden = false; S.paused = true; }
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) tutup(); });


  function kelSesuai(s, u) {
    if (!s.kel) return null;
    const a = String(s.kel.aktual || '').toLowerCase().replace(/[\s+.]/g, ''), b = String(u ? u.kel : '').toLowerCase().replace(/[\s+.]/g, '');
    return a === b && !s.kel.kurang.length;
  }
  function kelCatatan(s) {
    const u = unitById(s.unitId);
    if (!s.kel) return h('div', { className: 'kelnote wait' }, S.cekKel ? 'Kelengkapan belum dicek' : '');
    if (kelSesuai(s, u)) return h('div', { className: 'kelnote ok' }, '✔ Kelengkapan sesuai list' + (s.kel.catatan ? ' · ' + s.kel.catatan : ''));
    const t = [];
    if (u && s.kel.aktual && s.kel.aktual !== u.kel) t.push('Jenis: ' + s.kel.aktual + ' (list ' + u.kel + ')');
    if (s.kel.kurang.length) t.push('Kurang: ' + s.kel.kurang.join(', '));
    return h('div', { className: 'kelnote bad' }, '✖ ' + t.join(' · '));
  }
  // HP tertentu memang tanpa batok dari pabrik (hanya kabel). Daftar pola ada di config.js dan bisa diubah.
  function tanpaBatok(type) {
    const pola = CFG.TANPA_BATOK || [];
    for (let i = 0; i < pola.length; i++) { try { if (new RegExp(pola[i], 'i').test(type || '')) return true; } catch (e) { /* pola salah, lewati */ } }
    return false;
  }
  function bukaKel(s) {
    const u = unitById(s.unitId); if (!u) { toast('Pilih unit dulu', 'bad'); return; }
    const tb = tanpaBatok(u.type); let lihatBatok = !tb || (s.kel && s.kel.kurang.indexOf('Batok') >= 0);
    const pilihKurang = {}; let aktual = (s.kel && s.kel.aktual) || u.kel || '', catatan = (s.kel && s.kel.catatan) || '';
    ((s.kel && s.kel.kurang) || []).forEach(function (k) { pilihKurang[k] = 1; });
    const opsi = S.kelOptions.slice(); if (u.kel && opsi.indexOf(u.kel) < 0) opsi.unshift(u.kel);
    const box = h('div', {});
    function simpanKel(kurang) {
      s.kel = { aktual: aktual || u.kel, kurang: kurang, catatan: catatan }; simpan(); tutup(); render();
      toast(kurang.length || (aktual && aktual !== u.kel) ? 'Ketidaksesuaian dicatat' : catatan.trim() ? 'Keterangan dicatat' : 'Kelengkapan sesuai', kurang.length ? 'bad' : 'good');
    }
    function gambar() {
      box.textContent = '';
      box.append(h('h3', {}, 'Cek kelengkapan'), h('div', { className: 'sub' }, u.type + ' · di list: ', h('b', {}, u.kel || '(kosong)')),
        tb ? h('div', { className: 'pill blue', style: 'display:inline-block;margin-bottom:10px' }, 'Tanpa batok dari pabrik (kabel saja)') : '',
        h('button', { className: 'btn good block', textContent: '✔ Sesuai dengan list', onclick: function () { aktual = u.kel; catatan = ''; simpanKel([]); } }),
        h('div', { className: 'lbl', style: 'margin-top:16px' }, 'Atau ada yang tidak sesuai? Kelengkapan sebenarnya'));
      const sel = h('select', { className: 'sel' }); opsi.forEach(function (o) { sel.append(h('option', { value: o, selected: o === aktual }, o)); });
      sel.append(h('option', { value: '__lain', selected: opsi.indexOf(aktual) < 0 && !!aktual }, 'Lainnya (ketik sendiri)'));
      sel.onchange = function () { if (sel.value === '__lain') { const t = prompt('Tulis kelengkapan sebenarnya, mis. Unit only'); if (t) { aktual = t.trim(); opsi.push(aktual); } } else aktual = sel.value; gambar(); };
      box.append(sel, h('div', { className: 'lbl', style: 'margin-top:12px' }, 'Yang tidak ada'));
      const cs = h('div', { className: 'chips' });
      (lihatBatok ? ['Batok', 'Kabel data'] : ['Kabel data']).forEach(function (b) { cs.append(h('button', { className: pilihKurang[b] ? 'on' : '', textContent: b + ' tidak ada', onclick: function () { if (pilihKurang[b]) delete pilihKurang[b]; else pilihKurang[b] = 1; gambar(); } })); });
      box.append(cs);
      if (!lihatBatok) box.append(h('div', { className: 'sub', style: 'margin:0 0 6px' }, 'Tipe ini dari pabrik tanpa batok, hanya kabel. ', h('a', { href: '#', textContent: 'Ada batok di dus?', onclick: function (e) { e.preventDefault(); lihatBatok = true; gambar(); } })));
      box.append(h('div', { className: 'lbl', style: 'margin-top:8px' }, 'Keterangan lain (opsional)'));
      const cat = h('input', { className: 'field', placeholder: 'Mis. dus penyok, headset tidak ada, buku panduan kurang', value: catatan, style: 'padding:11px 14px;font-size:15px' }); cat.oninput = function () { catatan = cat.value; };
      box.append(cat, h('div', { className: 'acts' },
        h('button', { className: 'btn ghost', textContent: 'Nanti', onclick: tutup }),
        h('button', { className: 'btn primary', textContent: 'Simpan', onclick: function () {
          const k = Object.keys(pilihKurang);
          if (!k.length && (!aktual || aktual === u.kel) && !catatan.trim()) { toast('Pilih yang tidak ada, isi keterangan, atau tekan Sesuai', 'bad'); return; }
          simpanKel(k);
        } })));
    }
    gambar(); buka(box);
  }

  function bukaPilih(s) {
    let pilih = s.unitId, dec = s.decision || 'Datang', cari = '';
    const box = h('div', {});
    const dp = dipakai();
    function gambar() {
      box.textContent = '';
      const info = { beda: 'IMEI scan beda dengan data pembelian. Unit bertanda Saran paling mirip.', kembar: 'Ada lebih dari satu unit dengan 5 angka belakang sama.', tidak_ada: 'Tidak ada IMEI yang cocok. Cek unit fisiknya lalu pilih manual.', cocok: 'IMEI cocok.' };
      box.append(h('h3', {}, 'Pilih unit'), h('div', { className: 'sub' }, h('span', { className: 'mono' }, s.scan), ' · ' + info[s.kind]));
      const q = h('input', { className: 'field', placeholder: 'Cari type atau IMEI', value: cari, style: 'margin-bottom:10px' });
      q.oninput = function () { cari = q.value.toLowerCase(); daftar(); };
      box.append(q);
      const dv = h('div', {}); box.append(dv);
      function daftar() {
        dv.textContent = '';
        const semua = S.units.filter(function (u) { return u.id === s.unitId || !dp[u.id] || dp[u.id] === s; });
        const urut = semua.filter(function (u) { return s.cands.indexOf(u.id) >= 0; }).concat(semua.filter(function (u) { return s.cands.indexOf(u.id) < 0; }));
        urut.filter(function (u) { return !cari || (u.type + ' ' + u.imei).toLowerCase().indexOf(cari) >= 0; }).forEach(function (u) {
          dv.append(h('button', { className: 'opt' + (pilih === u.id ? ' on' : ''), onclick: function () { pilih = u.id; daftar(); } },
            s.cands.indexOf(u.id) >= 0 ? h('span', { className: 'tag' }, 'Saran') : '', h('b', {}, u.type), h('span', {}, [u.kel, u.imei ? 'IMEI ' + u.imei : 'IMEI kosong', u.tglBeli].filter(Boolean).join(' · '))));
        });
        if (!dv.children.length) dv.append(h('div', { className: 'empty' }, 'Tidak ada unit.'));
      }
      daftar();
      const seg = h('div', { className: 'seg' },
        h('button', { className: dec === 'Datang' ? 'on' : '', textContent: 'Datang', onclick: function () { dec = 'Datang'; gambar(); } }),
        h('button', { className: dec === 'Return' ? 'on ret' : '', textContent: 'Return', onclick: function () { dec = 'Return'; gambar(); } }));
      box.append(h('div', { className: 'lbl', style: 'margin-top:10px' }, 'Keputusan'), seg,
        h('div', { className: 'acts' },
          h('button', { className: 'btn ghost', textContent: 'Nanti', onclick: tutup }),
          h('button', { className: 'btn primary', textContent: 'Simpan', onclick: function () {
            if (!pilih) { toast('Pilih salah satu unit dulu', 'bad'); return; }
            s.unitId = pilih; s.decision = dec; s.error = ''; if (dec === 'Return') s.kel = null; simpan(); tutup(); render();
            if (S.cekKel && dec === 'Datang' && !s.kel) setTimeout(function () { bukaKel(s); }, 120);
          } })));
    }
    gambar(); buka(box);
  }

  function konfirmasi() {
    const siap = S.scans.filter(siapScan);
    const ganda = {}; let dobel = false;
    siap.forEach(function (s) { if (ganda[s.unitId]) dobel = true; ganda[s.unitId] = 1; });
    if (dobel) { toast('Ada unit yang dipilih dua kali. Cek tab Hasil scan.', 'bad'); return; }
    const datang = siap.filter(function (s) { return s.decision === 'Datang'; }).length;
    const ubah = siap.filter(function (s) { const u = unitById(s.unitId); return u && C.last5(u.imei) !== C.last5(s.scan); });
    const tdkSesuai = siap.filter(function (s) { return s.kel && s.decision === 'Datang' && !kelSesuai(s, unitById(s.unitId)); }).length;
    const box = h('div', {}, h('h3', {}, 'Simpan ke spreadsheet?'),
      h('div', { className: 'sub' }, 'Cabang ' + S.cabang + ' · ' + S.tgl),
      h('div', { className: 'alerts' }, h('span', { className: 'pill ok' }, 'Datang: ' + datang), h('span', { className: 'pill warn' }, 'Return: ' + (siap.length - datang)), h('span', { className: 'pill bad' }, 'IMEI dikoreksi: ' + ubah.length), h('span', { className: 'pill ' + (tdkSesuai ? 'bad' : 'ok') }, 'Kelengkapan tidak sesuai: ' + tdkSesuai)),
      h('div', { className: 'sub', style: 'margin-top:10px' }, 'Semua IMEI unit ini akan diganti dengan 15 angka hasil scan.' + (S.scans.length > siap.length ? ' ' + (S.scans.length - siap.length) + ' scan belum siap tidak ikut disimpan.' : '')));
    ubah.forEach(function (s) { const u = unitById(s.unitId); box.append(h('div', { className: 'item warn' }, h('div', {}, h('h4', {}, u.type), h('small', { className: 'mono' }, (u.imei || 'kosong') + ' → ' + s.scan)))); });
    box.append(h('div', { className: 'acts' },
      h('button', { className: 'btn ghost', textContent: 'Batal', onclick: tutup }),
      h('button', { className: 'btn primary', textContent: 'Ya, simpan', onclick: function () { kirim(siap); } })));
    buka(box);
  }

  async function kirim(siap) {
    S.busy = true; tutup(); S.paused = true; render(); $('btnKonfirmasi').textContent = 'Menyimpan...';
    try {
      const j = await api('confirm', { cabang: S.cabang, tgl: S.tgl, operator: S.nama, items: siap.map(function (s) { const it = { id: s.unitId, scan: s.scan, status: s.decision, hasil: s.kind }; if (s.kel && s.decision === 'Datang') it.kel = s.kel; return it; }) });
      const okId = {}, gagal = [];
      j.hasil.forEach(function (r) { if (r.ok) okId[r.id] = 1; else gagal.push(r); });
      S.scans = S.scans.filter(function (s) { return !(siapScan(s) && okId[s.unitId]); });
      gagal.forEach(function (g) { S.scans.forEach(function (s) { if (s.unitId === g.id) s.error = g.error; }); });
      simpan();
      const nOk = Object.keys(okId).length;
      if (nOk) { toast(nOk + ' unit berhasil diperbarui di spreadsheet', 'good'); nada([880, 1175, 1480]); status(nOk + ' unit tersimpan.', 'good'); }
      if (gagal.length) toast(gagal.length + ' unit gagal: ' + gagal[0].error, 'bad');
      try { const i = await api('init'); S.cabangList = i.cabang; S.kelOptions = i.kelOptions || S.kelOptions; tampilMain(); } catch (e) { await muatUnit(); }
    } catch (e) { toast(e.message, 'bad'); }
    S.busy = false; S.paused = false; render();
  }

  // ---------- kamera ----------
  const Cam = { stream: null, timer: null, detector: null, zx: null, running: false, busy: false, torch: false, cv: document.createElement('canvas') };

  function muatSkrip(urls) {
    return new Promise(function (resolve, reject) {
      let i = 0;
      (function coba() {
        if (i >= urls.length) return reject(new Error('Pustaka scan gagal dimuat'));
        const s = document.createElement('script'); s.src = urls[i++];
        s.onload = resolve; s.onerror = function () { s.remove(); coba(); };
        document.head.append(s);
      })();
    });
  }

  async function siapDetektor() {
    if ('BarcodeDetector' in window) {
      try {
        const sup = await window.BarcodeDetector.getSupportedFormats();
        const f = ['code_128', 'code_39', 'ean_13', 'itf', 'codabar', 'upc_a', 'qr_code', 'data_matrix'].filter(function (x) { return sup.indexOf(x) >= 0; });
        if (f.length) { Cam.detector = new window.BarcodeDetector({ formats: f }); return; }
      } catch (e) { /* pakai cadangan */ }
    }
    if (!window.ZXing) await muatSkrip(['https://unpkg.com/@zxing/library@0.21.3', 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3', 'https://unpkg.com/@zxing/library@latest']);
    const hints = new Map();
    hints.set(window.ZXing.DecodeHintType.POSSIBLE_FORMATS, [window.ZXing.BarcodeFormat.CODE_128, window.ZXing.BarcodeFormat.CODE_39, window.ZXing.BarcodeFormat.EAN_13, window.ZXing.BarcodeFormat.ITF, window.ZXing.BarcodeFormat.QR_CODE]);
    hints.set(window.ZXing.DecodeHintType.TRY_HARDER, true);
    Cam.zx = new window.ZXing.MultiFormatReader(); Cam.zx.setHints(hints);
  }

  async function tick() {
    if (Cam.busy || S.paused || S.busy) return;
    const v = $('video'); if (v.readyState < 2 || !v.videoWidth) return;
    Cam.busy = true;
    try {
      if (Cam.detector) {
        const r = await Cam.detector.detect(v);
        r.forEach(function (x) { handleCode(x.rawValue); });
      } else if (Cam.zx) {
        const sc = Math.min(1, 960 / v.videoWidth), cv = Cam.cv;
        cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
        cv.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, cv.width, cv.height);
        const bmp = new window.ZXing.BinaryBitmap(new window.ZXing.HybridBinarizer(new window.ZXing.HTMLCanvasElementLuminanceSource(cv)));
        try { handleCode(Cam.zx.decode(bmp).getText()); } catch (e) { /* tidak ada barcode di frame ini */ }
      }
    } catch (e) { /* abaikan frame bermasalah */ }
    Cam.busy = false;
  }

  function bantuanKamera(err) {
    const nama = err && err.name;
    const judul = nama === 'NotAllowedError' ? 'Izin kamera ditolak' : nama === 'NotFoundError' ? 'Kamera tidak ditemukan' : nama === 'NotReadableError' ? 'Kamera sedang dipakai aplikasi lain' : 'Kamera tidak bisa dibuka';
    const box = h('div', {}, h('h3', {}, judul),
      h('div', { className: 'sub' }, 'Ikuti langkah ini, lalu ketuk Mulai Scan lagi:'),
      h('ol', { className: 'help' },
        h('li', {}, 'Buka situs ini di Chrome (Android) atau Safari (iPhone), bukan dari dalam WhatsApp atau Instagram.'),
        h('li', {}, 'Android: ketuk ikon gembok di kiri alamat, pilih Izin, lalu Kamera menjadi Izinkan.'),
        h('li', {}, 'iPhone: ketuk "aA" di kiri alamat, pilih Pengaturan Situs Web, lalu Kamera menjadi Izinkan.'),
        h('li', {}, 'Tutup aplikasi lain yang memakai kamera, lalu muat ulang halaman.'),
        h('li', {}, 'Sementara itu, IMEI bisa diketik manual di kolom di bawah kamera.')),
      h('div', { className: 'acts' }, h('button', { className: 'btn primary', textContent: 'Mengerti', onclick: tutup })));
    buka(box);
  }

  async function camStart() {
    if (Cam.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { status('Browser tidak mendukung kamera. Gunakan Chrome atau Safari, atau ketik IMEI manual.', 'bad'); return; }
    $('btnCam').disabled = true; $('btnCam').textContent = 'Membuka kamera...';
    try {
      Cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) { $('btnCam').disabled = false; $('btnCam').textContent = 'Mulai Scan'; bantuanKamera(e); return; }
    const v = $('video'); v.srcObject = Cam.stream; v.hidden = false; $('frame').hidden = false; $('idle').hidden = true;
    try { await v.play(); } catch (e) { /* tetap lanjut */ }
    Cam.running = true; $('btnCam').disabled = false; $('btnCam').textContent = 'Stop Kamera'; $('btnCam').className = 'btn danger';
    const tr = Cam.stream.getVideoTracks()[0];
    try { const cap = tr.getCapabilities ? tr.getCapabilities() : {}; $('btnTorch').hidden = !cap.torch; } catch (e) { $('btnTorch').hidden = true; }
    status('Arahkan kamera ke barcode IMEI. Jarak 10-15 cm, cahaya cukup.', '');
    try { await siapDetektor(); } catch (e) { status('Pustaka scan gagal dimuat (butuh internet). Ketik IMEI manual.', 'bad'); }
    Cam.timer = setInterval(tick, 140);
  }
  function camStop() {
    if (Cam.timer) clearInterval(Cam.timer); Cam.timer = null;
    if (Cam.stream) Cam.stream.getTracks().forEach(function (t) { t.stop(); });
    Cam.stream = null; Cam.running = false; Cam.torch = false;
    const v = $('video'); v.srcObject = null; v.hidden = true; $('frame').hidden = true; $('idle').hidden = false; $('btnTorch').hidden = true;
    $('btnCam').textContent = 'Mulai Scan'; $('btnCam').className = 'btn primary';
  }
  async function torch() {
    const tr = Cam.stream && Cam.stream.getVideoTracks()[0]; if (!tr) return;
    Cam.torch = !Cam.torch;
    try { await tr.applyConstraints({ advanced: [{ torch: Cam.torch }] }); $('btnTorch').textContent = Cam.torch ? 'Senter nyala' : 'Senter'; } catch (e) { Cam.torch = false; toast('Senter tidak didukung di HP ini', 'bad'); }
  }

  // ---------- event ----------
  $('btnLogin').onclick = masuk;
  $('fPin').onkeydown = function (e) { if (e.key === 'Enter') masuk(); };
  $('btnCam').onclick = function () { if (Cam.running) camStop(); else camStart(); };
  $('btnTorch').onclick = torch;
  $('formManual').onsubmit = function (e) {
    e.preventDefault();
    const v = $('fManual').value; $('fManual').value = '';
    if (!v.trim()) return;
    lastCode = ''; // input manual tidak boleh tertahan jeda scan
    if (C.digits(v).length !== 15) { status('IMEI harus 15 angka (terbaca ' + C.digits(v).length + ' angka).', 'bad'); return; }
    handleCode(v);
  };
  $('tabBelum').onclick = function () { S.tab = 'belum'; render(); };
  $('tabHasil').onclick = function () { S.tab = 'hasil'; render(); };
  $('btnKonfirmasi').onclick = konfirmasi;
  $('cekKel').onchange = function () { S.cekKel = this.checked; simpan(); render(); };
  function pindah(v) {
    S.view = v;
    ['scan', 'dash', 'riw'].forEach(function (x) { $('v' + { scan: 'Scan', dash: 'Dash', riw: 'Riw' }[x]).hidden = x !== v; });
    Array.prototype.forEach.call($('nav').children, function (b) { b.className = b.dataset.v === v ? 'on' : ''; });
    document.querySelector('.dock').hidden = v !== 'scan';
    document.body.classList.toggle('no-dock', v !== 'scan');
    if (v !== 'scan') camStop();
    window.scrollTo(0, 0);
    if (v !== 'scan' && window.LHP && window.LHP[v]) window.LHP[v]();
  }
  Array.prototype.forEach.call($('nav').children, function (b) { b.onclick = function () { pindah(b.dataset.v); }; });
  document.body.classList.add('nav-on');
  window.LHP = { api: api, h: h, S: S, toast: toast, $: $, hariIni: hariIni };
  $('btnReload').onclick = function () { muatUnit(); toast('Daftar unit dimuat ulang'); };
  $('tgl').onchange = function () { S.tgl = this.value || hariIni(); simpan(); };
  $('cabang').onchange = function () {
    const baru = this.value;
    if (S.scans.length && !confirm('Hasil scan yang belum dikonfirmasi akan dihapus. Lanjutkan?')) { this.value = S.cabang; return; }
    S.cabang = baru; S.scans = []; S.units = []; simpan(); status('', ''); muatUnit();
  };
  $('btnKeluar').onclick = function () {
    if (!confirm('Keluar? Hasil scan yang belum dikonfirmasi akan hilang.')) return;
    camStop(); try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ }
    S.pin = ''; S.scans = []; $('main').hidden = true; $('login').hidden = false; $('fPin').value = '';
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden && Cam.running) camStop(); });

  // ---------- mulai ----------
  if (!CFG.APPS_SCRIPT_URL) $('urlWrap').hidden = false;
  const lama = muat();
  if (lama) { $('fNama').value = lama.nama || ''; if (lama.url && !CFG.APPS_SCRIPT_URL) $('fUrl').value = lama.url; }
  if (lama && lama.pin && lama.nama && (CFG.APPS_SCRIPT_URL || lama.url)) {
    S.url = CFG.APPS_SCRIPT_URL || lama.url; S.pin = lama.pin; S.nama = lama.nama; S.cabang = lama.cabang || ''; S.scans = lama.cabang ? (lama.scans || []) : []; S.cekKel = lama.cekKel !== false;
    if (lama.tgl === hariIni()) S.tgl = lama.tgl;
    $('btnLogin').textContent = 'Menghubungkan...';
    api('init').then(function (j) { S.cabangList = j.cabang; S.kelOptions = j.kelOptions || []; tampilMain(); }).catch(function (e) { $('errLogin').textContent = e.message; $('fPin').value = ''; $('btnLogin').textContent = 'Masuk'; });
  }
})();

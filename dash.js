// Lepas Hp Id - Dashboard & Riwayat kedatangan unit
(function () {
  'use strict';
  const L = window.LHP, h = L.h, $ = L.$, S = L.S;
  // palet kategorikal tervalidasi (biru, oranye, aqua) - urutan tetap
  const C1 = '#257de0', C2 = '#f47230', C3 = '#00b894';
  const ORD = ['#cce3fd', '#84b9f3', '#338ced', '#1757ac']; // urutan biru (umur unit Delay, makin tua makin gelap)
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function tgl(s, panjang) { if (!s) return '-'; const p = s.split('-'); return Number(p[2]) + ' ' + BLN[Number(p[1]) - 1] + (panjang ? ' ' + p[0] : ''); }
  function rp(n) { if (n >= 1e9) return 'Rp ' + (n / 1e9).toFixed(1).replace('.', ',') + ' M'; if (n >= 1e6) return 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' jt'; if (n >= 1e3) return 'Rp ' + Math.round(n / 1e3) + ' rb'; return 'Rp ' + n; }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  // ---------- tooltip (sentuh atau arahkan kursor) ----------
  const tip = h('div', { className: 'tipbox' }); tip.hidden = true; document.body.append(tip);
  function tampilTip(e) {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.textContent = t.dataset.tip; tip.hidden = false;
    const x = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8), y = e.clientY - tip.offsetHeight - 12;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = (y < 8 ? e.clientY + 18 : y) + 'px';
  }
  document.addEventListener('pointermove', tampilTip); document.addEventListener('pointerdown', tampilTip);
  document.addEventListener('scroll', function () { tip.hidden = true; }, true);

  // ---------- komponen ----------
  function kartu(judul, cap, isi, tabel) {
    const c = h('div', { className: 'ch' }, h('h3', {}, judul), h('div', { className: 'cap' }, cap || ''));
    const body = h('div', {}, isi); c.append(body);
    if (tabel) {
      let t = false;
      const b = h('button', { className: 'tbl', textContent: 'Tabel' });
      b.onclick = function () { t = !t; b.textContent = t ? 'Grafik' : 'Tabel'; body.textContent = ''; body.append(t ? tabel() : isi); };
      c.append(b);
    }
    return c;
  }
  function tabel(kolom, baris) {
    const tb = h('table', { className: 'tb' }, h('thead', {}, h('tr', {}, kolom.map(function (k, i) { return h('th', { className: i ? 'n' : '' }, k); }))),
      h('tbody', {}, baris.map(function (r) { return h('tr', {}, r.map(function (v, i) { return h('td', { className: i ? 'n' : '' }, v); })); })));
    return tb;
  }
  function legend(items) { return h('div', { className: 'legend' }, items.map(function (i) { return h('span', {}, h('i', { className: 'dot', style: 'background:' + i[1] }), i[0]); })); }
  // batang horizontal bertumpuk; segmen = [{v,c,n}]
  function hbar(rows, maxV, fmt) {
    const box = h('div', {});
    const mx = maxV || Math.max.apply(null, rows.map(function (r) { return r.segs.reduce(function (a, s) { return a + s.v; }, 0); }).concat([1]));
    rows.forEach(function (r) {
      const tot = r.segs.reduce(function (a, s) { return a + s.v; }, 0);
      const tr = h('div', { className: 'tr', style: 'width:' + (tot / mx * 100) + '%' });
      r.segs.forEach(function (s) { if (s.v > 0) { const i = h('i', { style: 'background:' + s.c + ';flex:' + s.v }); i.dataset.tip = r.nama + ' · ' + s.n + ': ' + num(s.v); tr.append(i); } });
      const wrap = h('div', { style: 'min-width:0' }, tr);
      box.append(h('div', { className: 'hb' }, h('div', { className: 'nm', title: r.nama }, r.nama), wrap, h('div', { className: 'vl' }, fmt ? fmt(r) : num(tot))));
    });
    if (!rows.length) box.append(h('div', { className: 'empty' }, 'Belum ada data.'));
    return box;
  }
  function kolom14(data) {
    const mx = Math.max.apply(null, data.map(function (d) { return d.jumlah; }).concat([1]));
    const box = h('div', {}), col = h('div', { className: 'col' }), xs = h('div', { className: 'colx' });
    data.forEach(function (d, i) {
      const c = h('div', {}, d.jumlah ? h('b', {}, d.jumlah) : '', h('i', { style: 'height:' + (d.jumlah / mx * 100) + '%' }));
      c.dataset.tip = tgl(d.tgl) + ': ' + d.jumlah + ' unit datang'; col.append(c);
      xs.append(h('span', {}, i % 2 === 0 || data.length < 8 ? String(Number(d.tgl.slice(8))) : ''));
    });
    box.append(col, xs); return box;
  }

  // ---------- DASHBOARD ----------
  let dMuat = 0;
  // Tampilkan hasil terakhir dari HP dulu (instan), lalu perbarui dari server
  async function dash(segar) {
    const body = $('dBody'); const id = ++dMuat;
    const key = 'lhp:dash:' + $('dPeriode').value + ':' + $('dCabang').value;
    let ada = false; const cat = h('div', { className: 'foot', style: 'padding:0 0 10px' });
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.ok) { body.textContent = ''; body.append(cat); gambarDash(c, body); ada = true; cat.textContent = 'Memperbarui data...'; } } catch (e) { /* abaikan */ }
    if (!ada) { body.textContent = ''; body.append(h('div', { className: 'empty' }, 'Memuat dashboard... (pertama kali bisa beberapa detik, berikutnya instan)')); }
    try {
      const d = await L.api('dashboard', { periode: $('dPeriode').value, cabang: $('dCabang').value, segar: segar === true });
      if (id !== dMuat) return;
      try { localStorage.setItem(key, JSON.stringify(d)); } catch (e) { /* penyimpanan penuh */ }
      body.textContent = ''; gambarDash(d, body);
    } catch (e) { if (id !== dMuat) return; if (ada) cat.textContent = 'Gagal memperbarui: ' + e.message; else { body.textContent = ''; body.append(h('div', { className: 'empty' }, e.message)); } }
  }
  function kpi(k, v, sub, warna, hero) {
    return h('div', { className: 'kpi' + (hero ? ' hero' : '') }, h('div', { className: 'k' }, warna ? h('i', { className: 'dot', style: 'background:' + warna }) : '', k), h('div', { className: 'v' }, v), sub ? h('div', { className: 'sub' }, sub) : '');
  }
  function gambarDash(d, body) {
    const k = d.kpi;
    const ket = d.dari ? 'Unit dibeli ' + tgl(d.dari) + ' - ' + tgl(d.hari) : 'Semua unit di sheet PEMBELIAN';
    body.append(h('div', { className: 'kpis' },
      kpi('Unit belum datang (Delay)', num(k.delay), k.modalDelay ? 'Modal tertahan ' + rp(k.modalDelay) : 'Tidak ada modal tertahan', C2, true),
      kpi('Total dibeli', num(k.total), ket, C1),
      kpi('Sudah datang', num(k.ready), k.total ? Math.round(k.ready * 100 / k.total) + '% dari total' : '', C1),
      kpi('Return / Clear', num(k.ret + k.clear), k.modalReturn ? 'Modal return ' + rp(k.modalReturn) : '', C3),
      kpi('Nilai modal', rp(k.modalTotal), 'Semua unit periode ini')));

    // per cabang
    const lg = legend([['Datang', C1], ['Delay', C2], ['Return/Clear', C3]]);
    const rowsC = d.cabang.map(function (c) { return { nama: c.nama, segs: [{ v: c.ready, c: C1, n: 'Datang' }, { v: c.delay, c: C2, n: 'Delay' }, { v: c.ret + c.clear, c: C3, n: 'Return/Clear' }] }; });
    body.append(kartu('Status unit per cabang', ket, h('div', {}, lg, hbar(rowsC)), function () {
      return tabel(['Cabang', 'Datang', 'Delay', 'Return/Clear', 'Rata-rata hari'], d.cabang.map(function (c) { return [c.nama, c.ready, c.delay, c.ret + c.clear, c.lama == null ? '-' : c.lama]; }));
    }));

    // tren
    const totTren = d.tren.reduce(function (a, x) { return a + x.jumlah; }, 0);
    body.append(kartu('Kedatangan 14 hari terakhir', totTren + ' unit datang · tanggal sesuai TGL DATANG', kolom14(d.tren), function () {
      return tabel(['Tanggal', 'Unit datang'], d.tren.map(function (x) { return [tgl(x.tgl, true), x.jumlah]; }));
    }));

    // umur unit delay
    const kunci = Object.keys(d.umur), wr = ['#84b9f3', '#338ced', '#1757ac', '#0e3d7e', '#9c9c9c'];
    const rowsU = kunci.map(function (n, i) { return { nama: n, segs: [{ v: d.umur[n], c: wr[i], n: 'Unit Delay' }] }; });
    const isiU = h('div', {}, hbar(rowsU));
    if (d.tertua.length) {
      isiU.append(h('div', { className: 'lbl', style: 'margin-top:12px' }, 'Delay paling lama'));
      d.tertua.slice(0, 5).forEach(function (t) { isiU.append(h('div', { className: 'item warn', style: 'margin-bottom:6px;box-shadow:none;background:var(--b50)' }, h('div', {}, h('h4', {}, t.type), h('small', {}, t.cabang + ' · ' + t.id)), h('span', { className: 'chip warn' }, t.hari + ' hari'))); });
    }
    body.append(kartu('Umur unit yang belum datang', 'Dihitung dari TGL BELI sampai hari ini', isiU, function () {
      return tabel(['Umur', 'Unit'], kunci.map(function (n) { return [n, d.umur[n]]; }));
    }));

    // lama datang
    const lama = d.cabang.filter(function (c) { return c.lama != null; });
    if (lama.length) {
      const mx = Math.max.apply(null, lama.map(function (c) { return c.lama; }).concat([1]));
      body.append(kartu('Rata-rata lama sampai datang', 'Hari dari TGL BELI sampai TGL DATANG', hbar(lama.map(function (c) { return { nama: c.nama, segs: [{ v: c.lama, c: C1, n: 'Hari' }] }; }), mx, function (r) { return r.segs[0].v + ' h'; })));
    }

    // brand & pos
    if (d.brand.length) body.append(kartu('Brand terbanyak', 'Datang dan masih Delay', h('div', {}, legend([['Datang/Return', C1], ['Delay', C2]]), hbar(d.brand.map(function (b) { return { nama: b.nama, segs: [{ v: b.total - b.delay, c: C1, n: 'Datang/Return' }, { v: b.delay, c: C2, n: 'Delay' }] }; }))), function () {
      return tabel(['Brand', 'Total', 'Delay'], d.brand.map(function (b) { return [b.nama, b.total, b.delay]; }));
    }));
    if (d.pos.length > 1) body.append(kartu('Per POS', 'Datang dan masih Delay', h('div', {}, legend([['Datang/Return', C1], ['Delay', C2]]), hbar(d.pos.map(function (b) { return { nama: b.nama, segs: [{ v: b.total - b.delay, c: C1, n: 'Datang/Return' }, { v: b.delay, c: C2, n: 'Delay' }] }; })))));

    // kelengkapan
    const kl = d.kelengkapan, kt = kl.total;
    const pers = kt.dicek ? Math.round(kt.sesuai * 100 / kt.dicek) : null;
    const isiK = h('div', {});
    if (!kt.dicek) isiK.append(h('div', { className: 'empty' }, 'Belum ada unit yang dicek kelengkapannya pada periode ini.'));
    else {
      isiK.append(h('div', { className: 'pct' }, pers + '%'), h('div', { className: 'cap' }, kt.sesuai + ' dari ' + kt.dicek + ' unit lengkap sesuai list' + (kt.tidakDicek ? ' · ' + kt.tidakDicek + ' tidak dicek' : '')));
      const sp = h('div', { className: 'split' });
      [[kt.sesuai, C1, 'Sesuai list'], [kt.tidak, C2, 'Tidak sesuai']].forEach(function (x) { if (x[0]) { const i = h('i', { style: 'background:' + x[1] + ';flex:' + x[0] }); i.dataset.tip = x[2] + ': ' + x[0] + ' unit'; sp.append(i); } });
      isiK.append(sp, legend([['Sesuai list', C1], ['Tidak sesuai', C2]]));
    }
    body.append(kartu('Kelengkapan unit datang', 'Kelengkapan di list pembelian vs kenyataan di kantor', isiK));
    if (kl.kekurangan.length) body.append(kartu('Barang yang paling sering kurang', 'Jumlah unit', hbar(kl.kekurangan.map(function (x) { return { nama: x.nama, segs: [{ v: x.jumlah, c: C2, n: 'Unit' }] }; })), function () {
      return tabel(['Barang', 'Unit'], kl.kekurangan.map(function (x) { return [x.nama, x.jumlah]; }));
    }));
    if (kl.perCabang.some(function (c) { return c.dicek; })) body.append(kartu('Ketidaksesuaian per cabang', 'Unit tidak sesuai dibanding yang dicek', h('div', {}, legend([['Sesuai', C1], ['Tidak sesuai', C2]]), hbar(kl.perCabang.map(function (c) { return { nama: c.nama, segs: [{ v: c.dicek - c.tidak, c: C1, n: 'Sesuai' }, { v: c.tidak, c: C2, n: 'Tidak sesuai' }] }; }), 0, function (r) { return r.segs[1].v + '/' + (r.segs[0].v + r.segs[1].v); }))));
    if (kl.perPic.length) body.append(kartu('Ketidaksesuaian per PIC / seller', 'Dari kolom PIC di PEMBELIAN, terbanyak di atas', h('div', {}, legend([['Sesuai', C1], ['Tidak sesuai', C2]]), hbar(kl.perPic.map(function (c) { return { nama: c.nama, segs: [{ v: c.dicek - c.tidak, c: C1, n: 'Sesuai' }, { v: c.tidak, c: C2, n: 'Tidak sesuai' }] }; }), 0, function (r) { return r.segs[1].v + '/' + (r.segs[0].v + r.segs[1].v); }))));
    if (kl.terbaru.length) {
      const dv = h('div', {});
      kl.terbaru.forEach(function (x) { dv.append(h('div', { className: 'item bad', style: 'box-shadow:none;background:var(--b50);margin-bottom:6px' }, h('div', {}, h('h4', {}, x.type), h('small', {}, tgl(x.tgl) + ' · ' + x.cabang + ' · ' + x.id), h('small', {}, 'List: ' + (x.kelList || '-') + (x.kelAktual && x.kelAktual !== x.kelList ? ' → Aktual: ' + x.kelAktual : '')), x.kurang ? h('small', { style: 'color:var(--bad);font-weight:700' }, 'Kurang: ' + x.kurang) : '', x.catatan ? h('small', {}, 'Catatan: ' + x.catatan) : ''))); });
      body.append(kartu('Ketidaksesuaian terbaru', '', dv));
    }
    body.append(h('div', { className: 'foot', style: 'padding-bottom:0' }, 'Data diambil langsung dari sheet PEMBELIAN dan LOG PENGECEKAN. Tekan tombol muat ulang di atas untuk memperbarui.'));
  }

  // ---------- RIWAYAT ----------
  const R = { rows: [], total: 0, id: 0 };
  function kelInfo(r) {
    if (!r.sesuai || r.sesuai === 'TIDAK DICEK') return h('small', {}, 'Kelengkapan: ' + (r.kel || '-') + ' (tidak dicek)');
    if (r.sesuai === 'SESUAI') return h('small', { style: 'color:var(--ok);font-weight:700' }, '✔ Kelengkapan sesuai list (' + (r.kel || '-') + ')');
    const t = []; if (r.kelAktual && r.kelAktual !== r.kel) t.push('Aktual: ' + r.kelAktual + ' (list ' + r.kel + ')'); if (r.kurang) t.push('Kurang: ' + r.kurang);
    return h('small', { style: 'color:var(--bad);font-weight:700' }, '✖ ' + t.join(' · '));
  }
  function kartuRiw(r) {
    const kls = r.status === 'return' ? 'warn' : r.sesuai === 'TIDAK SESUAI' ? 'bad' : 'ok';
    const nm = r.status === 'ready' ? 'Ready' : r.status === 'return' ? 'Return' : 'Clear';
    return h('div', { className: 'rw ' + kls },
      h('div', { className: 'a' }, h('div', {}, h('h4', {}, r.type), h('small', {}, r.cabang + ' · ' + r.id)), h('span', { className: 'chip ' + (kls === 'warn' ? 'warn' : 'ok') }, nm)),
      h('small', { className: 'mono' }, 'IMEI ' + (r.imei || '-')),
      r.imeiLama && r.imeiLama !== r.imei ? h('small', {}, 'IMEI lama di list: ' + r.imeiLama) : '',
      kelInfo(r), r.catatan ? h('small', {}, 'Catatan: ' + r.catatan) : '',
      h('small', {}, [r.petugas ? 'Dicek oleh ' + r.petugas : '', r.pic ? 'PIC ' + r.pic : '', r.tglBeli ? 'Beli ' + tgl(r.tglBeli) : ''].filter(Boolean).join(' · ')));
  }
  function gambarRiw() {
    const box = $('rList'); box.textContent = '';
    let tg = '';
    R.rows.forEach(function (r) { if (r.tglDatang !== tg) { tg = r.tglDatang; box.append(h('div', { className: 'dt' }, tgl(tg, true))); } box.append(kartuRiw(r)); });
    if (!R.rows.length) box.append(h('div', { className: 'empty' }, 'Tidak ada kedatangan pada filter ini.'));
    const ts = R.rows.filter(function (r) { return r.sesuai === 'TIDAK SESUAI'; }).length;
    const info = $('rInfo'); info.textContent = '';
    info.append(h('span', { className: 'pill blue' }, R.total + ' unit'), ts ? h('span', { className: 'pill bad' }, ts + ' kelengkapan tidak sesuai') : '');
    $('rMore').hidden = R.rows.length >= R.total; $('rCsv').hidden = !R.rows.length;
  }
  function paramRiw(offset, limit) { return { dari: $('rDari').value, sampai: $('rSampai').value, cabang: $('rCabang').value, status: $('rStatus').value, q: $('rQ').value, offset: offset, limit: limit }; }
  async function riw(tambah, segar) {
    const id = ++R.id;
    if (!tambah) { $('rList').textContent = ''; $('rList').append(h('div', { className: 'empty' }, 'Memuat riwayat...')); }
    try {
      const j = await L.api('riwayat', Object.assign(paramRiw(tambah ? R.rows.length : 0, 60), { segar: segar === true }));
      if (id !== R.id) return;
      R.total = j.total; R.rows = tambah ? R.rows.concat(j.rows) : j.rows; gambarRiw();
    } catch (e) { $('rList').textContent = ''; $('rList').append(h('div', { className: 'empty' }, e.message)); }
  }
  async function csv() {
    $('rCsv').disabled = true; $('rCsv').textContent = 'Menyiapkan...';
    try {
      let semua = [], off = 0;
      for (let i = 0; i < 15; i++) { const j = await L.api('riwayat', paramRiw(off, 200)); semua = semua.concat(j.rows); off += 200; if (semua.length >= j.total) break; }
      const k = ['tglDatang', 'cabang', 'id', 'type', 'imei', 'imeiLama', 'status', 'kel', 'kelAktual', 'sesuai', 'kurang', 'catatan', 'petugas', 'pic'];
      const esc = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      const isi = '﻿' + [k.join(',')].concat(semua.map(function (r) { return k.map(function (x) { return x === 'imei' || x === 'imeiLama' ? '="' + (r[x] || '') + '"' : esc(r[x]); }).join(','); })).join('\r\n');
      const a = h('a', { href: URL.createObjectURL(new Blob([isi], { type: 'text/csv' })), download: 'riwayat-kedatangan-' + $('rDari').value + '-sd-' + $('rSampai').value + '.csv' });
      document.body.append(a); a.click(); a.remove();
    } catch (e) { L.toast(e.message, 'bad'); }
    $('rCsv').disabled = false; $('rCsv').textContent = 'Unduh CSV';
  }

  // ---------- rekap harian: PDF / CSV ----------
  function unduh(blob, nama) { const a = h('a', { href: URL.createObjectURL(blob), download: nama }); document.body.append(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 4000); }
  async function rekap(jenis) {
    const b = $(jenis === 'pdf' ? 'rkPdf' : 'rkCsv'), t0 = b.textContent; b.disabled = true; b.textContent = 'Menyiapkan...';
    try {
      const j = await L.api('rekap', { tgl: $('rkTgl').value, cabang: $('rkCabang').value, segar: true });
      const nm = 'rekap-harian-' + j.tgl + '-' + j.cabang;
      if (jenis === 'pdf') unduh(window.LhpPdf.rekapPdf(j), nm + '.pdf'); else unduh(window.LhpPdf.rekapCsv(j), nm + '.csv');
      L.toast('Rekap ' + j.tgl + ': ' + j.ringkas.masuk + ' masuk, ' + j.ringkas.delay + ' delay, ' + j.ringkas.ret + ' return', 'good');
    } catch (e) { L.toast(e.message, 'bad'); }
    b.disabled = false; b.textContent = t0;
  }
  $('rkPdf').onclick = function () { rekap('pdf'); }; $('rkCsv').onclick = function () { rekap('csv'); };

  function isiCabang(sel) { sel.textContent = ''; sel.append(h('option', { value: 'Semua' }, 'Semua cabang')); S.cabangList.forEach(function (c) { sel.append(h('option', { value: c.nama }, c.nama)); }); }
  L.siap = function () {
    const dc = $('dCabang').value, rc = $('rCabang').value; isiCabang($('dCabang')); isiCabang($('rCabang')); isiCabang($('rkCabang')); if (dc) $('dCabang').value = dc; if (rc) $('rCabang').value = rc;
    if (!$('rkTgl').value) $('rkTgl').value = L.hariIni();
    if (!$('rSampai').value) { $('rSampai').value = L.hariIni(); const d = new Date(); d.setDate(d.getDate() - 6); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); $('rDari').value = d.toISOString().slice(0, 10); }
  };
  L.dash = function () { dash(); }; L.riw = function () { riw(false); };
  $('dPeriode').onchange = function () { dash(); }; $('dCabang').onchange = function () { dash(); };
  ['rDari', 'rSampai', 'rCabang', 'rStatus'].forEach(function (i) { $(i).onchange = function () { riw(false); }; });
  $('rForm').onsubmit = function (e) { e.preventDefault(); riw(false); };
  $('rMore').onclick = function () { riw(true); };
  $('rCsv').onclick = csv;
  // tombol muat ulang di header ikut memperbarui halaman yang sedang dibuka
  $('btnReload').addEventListener('click', function () { if (S.view === 'dash') dash(true); else if (S.view === 'riw') riw(false, true); });
  if (!$('main').hidden) L.siap();
})();

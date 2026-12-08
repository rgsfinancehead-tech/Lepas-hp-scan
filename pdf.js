// Lepas Hp Id - pembuat PDF rekap harian (tanpa pustaka luar, tanpa internet)
(function () {
  'use strict';
  const W = 595.28, H = 841.89, M = 36;
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function tglIndo(s) { const p = String(s || '').split('-'); return p.length === 3 ? Number(p[2]) + ' ' + BLN[Number(p[1]) - 1] + ' ' + p[0] : s; }
  const BIRU = [0.043, 0.239, 0.569], BIRU2 = [0.145, 0.490, 0.878], ORANYE = [0.957, 0.447, 0.188], AQUA = [0, 0.722, 0.58], TEKS = [0.063, 0.129, 0.247], ABU = [0.365, 0.435, 0.56], MUDA = [0.89, 0.937, 1];

  function lebar(t, size, bold) {
    let w = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      w += /[il.,;:'|!]/.test(c) ? 0.26 : /[fjtr\/()\- ]/.test(c) ? 0.31 : /[mwMW]/.test(c) ? 0.83 : /[A-Z]/.test(c) ? 0.68 : /\d/.test(c) ? 0.556 : 0.52;
    }
    return w * size * (bold ? 1.07 : 1);
  }
  function potong(t, maks, size, bold) {
    t = String(t == null ? '' : t);
    if (lebar(t, size, bold) <= maks) return t;
    while (t.length > 1 && lebar(t + '..', size, bold) > maks) t = t.slice(0, -1);
    return t + '..';
  }
  function esc(t) {
    let o = '';
    for (let i = 0; i < t.length; i++) {
      let c = t.charCodeAt(i);
      if (c === 0xB7 || c === 0x2013 || c === 0x2014) c = 45;
      if (c > 255) c = 63;
      const ch = String.fromCharCode(c);
      o += (ch === '\\' || ch === '(' || ch === ')') ? '\\' + ch : ch;
    }
    return o;
  }
  function Pdf() { this.pages = []; this.baru(); }
  Pdf.prototype.baru = function () { this.p = []; this.pages.push(this.p); };
  Pdf.prototype.rect = function (x, y, w, h, c) { this.p.push(c.join(' ') + ' rg ' + x.toFixed(2) + ' ' + (H - y - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'); };
  Pdf.prototype.garis = function (x1, y, x2, c) { this.p.push(c.join(' ') + ' RG 0.5 w ' + x1.toFixed(2) + ' ' + (H - y).toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + (H - y).toFixed(2) + ' l S'); };
  Pdf.prototype.teks = function (x, y, t, size, bold, c, rata, lbr) {
    t = String(t == null ? '' : t);
    if (rata === 'r') x = x + lbr - lebar(t, size, bold);
    this.p.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + (c || TEKS).join(' ') + ' rg ' + x.toFixed(2) + ' ' + (H - y).toFixed(2) + ' Td (' + esc(t) + ') Tj ET');
  };
  Pdf.prototype.biner = function () {
    const n = this.pages.length;
    const objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    const kids = []; for (let i = 0; i < n; i++) kids.push((5 + i * 2) + ' 0 R');
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    for (let i = 0; i < n; i++) {
      const isi = this.pages[i].join('\n');
      objs[5 + i * 2] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>';
      objs[6 + i * 2] = '<< /Length ' + isi.length + ' >>\nstream\n' + isi + '\nendstream';
    }
    let out = '%PDF-1.4\n'; const off = [];
    for (let i = 1; i < objs.length; i++) { off[i] = out.length; out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    const x = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (let i = 1; i < objs.length; i++) out += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
    const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255;
    return new Blob([u], { type: 'application/pdf' });
  };

  // tabel dengan kepala berulang di tiap halaman
  function tabel(pdf, y, judul, warna, kolom, baris, kosong) {
    if (y > H - 110) { pdf.baru(); y = M; }
    pdf.rect(M, y, 5, 16, warna); pdf.teks(M + 11, y + 12, judul, 11, true, TEKS); y += 24;
    const kepala = function () {
      pdf.rect(M, y, W - 2 * M, 16, MUDA); let x = M;
      kolom.forEach(function (k) { pdf.teks(x + 4, y + 11, k.t, 8, true, BIRU, k.r ? 'r' : '', k.w - 8); x += k.w; }); y += 16;
    };
    kepala();
    if (!baris.length) { pdf.teks(M + 4, y + 12, kosong || 'Tidak ada data.', 9, false, ABU); return y + 26; }
    baris.forEach(function (r) {
      if (y > H - 50) { pdf.baru(); y = M; kepala(); }
      let x = M;
      kolom.forEach(function (k, i) { pdf.teks(x + 4, y + 11, potong(r[i], k.w - 8, 8.5, false), 8.5, false, k.c ? k.c(r) : TEKS, k.r ? 'r' : '', k.w - 8); x += k.w; });
      pdf.garis(M, y + 15, W - M, [0.86, 0.9, 0.97]); y += 16;
    });
    return y + 14;
  }

  function kelTeks(r) { if (!r.sesuai || r.sesuai === 'TIDAK DICEK') return 'Tidak dicek'; if (r.sesuai === 'SESUAI') return 'Sesuai' + (r.catatan ? ' - ' + r.catatan : ''); return 'Kurang: ' + (r.kurang || '-') + (r.catatan ? ' (' + r.catatan + ')' : ''); }

  function rekapPdf(d) {
    const pdf = new Pdf(), R = d.ringkas;
    pdf.rect(0, 0, W, 78, BIRU);
    pdf.teks(M, 36, 'Rekap Kedatangan Unit', 19, true, [1, 1, 1]);
    pdf.teks(M, 56, 'Lepas Hp Id', 11, false, [0.86, 0.92, 1]);
    pdf.teks(W - M - 220, 36, tglIndo(d.tgl), 13, true, [1, 1, 1], 'r', 220);
    pdf.teks(W - M - 220, 56, 'Cabang: ' + d.cabang, 10, false, [0.86, 0.92, 1], 'r', 220);
    let y = 96;
    [['Unit masuk', R.masuk, BIRU2], ['Delay (belum datang)', R.delay, ORANYE], ['Return', R.ret, AQUA]].forEach(function (b, i) {
      const x = M + i * (166 + 12);
      pdf.rect(x, y, 166, 52, MUDA); pdf.rect(x, y, 5, 52, b[2]);
      pdf.teks(x + 14, y + 17, b[0], 9, false, ABU); pdf.teks(x + 14, y + 42, String(b[1]), 22, true, TEKS);
    });
    y += 72;
    if (R.perCabang.length > 1 || d.cabang === 'Semua') {
      y = tabel(pdf, y, 'Ringkasan per cabang', BIRU2, [{ t: 'Cabang', w: 223 }, { t: 'Masuk', w: 100, r: 1 }, { t: 'Delay', w: 100, r: 1 }, { t: 'Return', w: 100, r: 1 }],
        R.perCabang.map(function (c) { return [c.nama, c.masuk, c.delay, c.ret]; }), 'Tidak ada data.');
    }
    const no = function (a) { return a.map(function (r, i) { return [i + 1].concat(r); }); };
    y = tabel(pdf, y, 'Unit masuk (' + R.masuk + ')', BIRU2, [{ t: 'No', w: 26 }, { t: 'Type', w: 175 }, { t: 'Cabang', w: 58 }, { t: 'IMEI', w: 98 }, { t: 'Kelengkapan', w: 166, c: function (r) { return /^Kurang/.test(r[4]) ? [0.85, 0.18, 0.23] : TEKS; } }],
      no(d.masuk.map(function (r) { return [r.type, r.cabang, r.imei, kelTeks(r)]; })), 'Tidak ada unit masuk pada tanggal ini.');
    y = tabel(pdf, y, 'Delay - belum datang (' + R.delay + ')', ORANYE, [{ t: 'No', w: 26 }, { t: 'Type', w: 210 }, { t: 'Cabang', w: 70 }, { t: 'IMEI', w: 98 }, { t: 'Umur (hari)', w: 119, r: 1 }],
      no(d.delay.map(function (r) { return [r.type, r.cabang, r.imei, r.hari == null ? '-' : r.hari]; })), 'Tidak ada unit Delay.');
    y = tabel(pdf, y, 'Return (' + R.ret + ')', AQUA, [{ t: 'No', w: 26 }, { t: 'Type', w: 210 }, { t: 'Cabang', w: 70 }, { t: 'IMEI', w: 98 }, { t: 'Dicek oleh', w: 119 }],
      no(d.ret.map(function (r) { return [r.type, r.cabang, r.imei, r.petugas || '-']; })), 'Tidak ada unit Return.');
    const n = pdf.pages.length;
    pdf.pages.forEach(function (pg, i) {
      pdf.p = pg;
      pdf.teks(M, H - 20, 'Lepas Hp Id - dibuat ' + d.dibuat, 8, false, ABU);
      pdf.teks(W - M - 100, H - 20, 'Halaman ' + (i + 1) + ' dari ' + n, 8, false, ABU, 'r', 100);
    });
    return pdf.biner();
  }

  function rekapCsv(d) {
    const e = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    const im = function (v) { return '="' + (v || '') + '"'; };
    const baris = [['Jenis', 'Tanggal', 'Cabang', 'ID unit', 'Type', 'IMEI', 'Kelengkapan', 'Umur hari', 'Dicek oleh']];
    d.masuk.forEach(function (r) { baris.push(['Masuk', d.tgl, r.cabang, r.id, r.type, 'IM:' + r.imei, kelTeks(r), '', r.petugas]); });
    d.delay.forEach(function (r) { baris.push(['Delay', d.tgl, r.cabang, r.id, r.type, 'IM:' + r.imei, '', r.hari == null ? '' : r.hari, '']); });
    d.ret.forEach(function (r) { baris.push(['Return', d.tgl, r.cabang, r.id, r.type, 'IM:' + r.imei, '', '', r.petugas]); });
    const t = '﻿' + baris.map(function (r) { return r.map(function (v) { return String(v).indexOf('IM:') === 0 ? im(v.slice(3)) : e(v); }).join(','); }).join('\r\n');
    return new Blob([t], { type: 'text/csv' });
  }

  window.LhpPdf = { rekapPdf: rekapPdf, rekapCsv: rekapCsv };
})();

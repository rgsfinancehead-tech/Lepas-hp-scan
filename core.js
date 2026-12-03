// Logika inti Pengecekan Unit (tanpa DOM, bisa diuji di Node)
(function (root) {
  const norm = function (s) { return String(s == null ? '' : s).trim(); };
  const digits = function (s) { return norm(s).replace(/\D/g, ''); };
  function last5(s) { const d = digits(s); return d ? ('00000' + d).slice(-5) : ''; }

  function parseTable(text) {
    text = String(text).replace(/\r/g, '');
    const first = text.split('\n')[0] || '';
    const delim = first.indexOf('\t') >= 0 ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return norm(x) !== ''; }); });
  }

  const ALIAS = {
    id: ['id unit', 'id'], tglBeli: ['tgl beli', 'tanggal beli'], tglDatang: ['tgl datang', 'tanggal datang'],
    status: ['status'], cabang: ['cabang'], type: ['type hp', 'type', 'nama unit'],
    kel: ['kel', 'kelengkapan'], imei: ['imei']
  };

  function mapUnits(table) {
    if (!table.length) return { error: 'Data kosong' };
    const headers = table[0].map(norm);
    const low = headers.map(function (h) { return h.toLowerCase(); });
    const idx = {};
    Object.keys(ALIAS).forEach(function (k) {
      idx[k] = low.findIndex(function (h) { return ALIAS[k].indexOf(h) >= 0; });
    });
    const hilang = ['id', 'status', 'cabang', 'type', 'imei'].filter(function (k) { return idx[k] < 0; });
    if (hilang.length) return { error: 'Kolom tidak ditemukan: ' + hilang.map(function (k) { return ALIAS[k][0].toUpperCase(); }).join(', ') };
    const rows = table.slice(1).map(function (r) { const x = r.slice(); while (x.length < headers.length) x.push(''); return x; });
    const get = function (r, k) { return idx[k] >= 0 ? norm(r[idx[k]]) : ''; };
    const units = rows.map(function (r, i) {
      return {
        row: i, id: get(r, 'id'), status: get(r, 'status').toLowerCase(), cabang: get(r, 'cabang').toLowerCase(),
        cabangRaw: get(r, 'cabang'), type: get(r, 'type'), kel: get(r, 'kel'), imei: get(r, 'imei'), tglBeli: get(r, 'tglBeli')
      };
    }).filter(function (u) { return u.id; });
    return { headers: headers, rows: rows, idx: idx, units: units };
  }

  // beda 1 angka, atau dua angka bersebelahan tertukar
  function similar5(a, b) {
    const d = [];
    for (let i = 0; i < 5; i++) if (a[i] !== b[i]) d.push(i);
    if (d.length === 1) return true;
    return d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]];
  }

  // pending = unit Delay di cabang terpilih yang belum dipakai scan lain
  function classify(scan, pending) {
    const d = digits(scan);
    if (d.length !== 15) return { kind: 'invalid', candidates: [] };
    const k = last5(d);
    const exact = pending.filter(function (u) {
      const ud = digits(u.imei);
      return last5(u.imei) === k && (ud.length !== 15 || ud === d);
    });
    if (exact.length === 1) return { kind: 'cocok', unitId: exact[0].id, candidates: exact };
    if (exact.length > 1) return { kind: 'kembar', candidates: exact };
    const mirip = pending.filter(function (u) { const e = last5(u.imei); return e && similar5(e, k); });
    if (mirip.length) return { kind: 'beda', candidates: mirip };
    return { kind: 'tidak_ada', candidates: pending.filter(function (u) { return !digits(u.imei); }) };
  }

  function planConfirm(units, scans, cabang) {
    const byId = {}; units.forEach(function (u) { byId[u.id] = u; });
    const items = [], errors = [], used = {}; let tunda = 0;
    scans.forEach(function (s, i) {
      const dec = s.decision || (s.kind === 'cocok' ? 'Datang' : '');
      if (!dec) { tunda++; return; }
      const tag = 'Scan ' + s.scan + ': ';
      if (!s.unitId) { errors.push(tag + 'unit belum dipilih'); return; }
      const u = byId[s.unitId];
      if (!u) { errors.push(tag + 'unit tidak ditemukan'); return; }
      if (u.status !== 'delay') { errors.push(tag + u.id + ' sudah tidak Delay'); return; }
      if (u.cabang !== String(cabang).toLowerCase()) { errors.push(tag + u.id + ' bukan cabang ' + cabang); return; }
      if (used[u.id]) { errors.push(tag + 'unit ' + u.id + ' dipilih lebih dari sekali'); return; }
      used[u.id] = true;
      items.push({ scanIndex: i, unit: u, imeiLama: u.imei, imeiBaru: digits(s.scan), status: dec === 'Return' ? 'Return' : 'Ready', kind: s.kind });
    });
    return { items: items, errors: errors, tunda: tunda };
  }

  function applyPlan(state, plan, tgl, cabang) {
    const log = [], now = new Date().toISOString();
    plan.items.forEach(function (it) {
      const u = it.unit, row = state.rows[u.row];
      log.push({ waktu: now, tgl: tgl, cabang: cabang, id: u.id, type: u.type, imeiLama: u.imei, imeiBaru: it.imeiBaru, hasil: it.kind, statusBaru: it.status });
      u.status = it.status.toLowerCase();
      u.imei = it.imeiBaru;
      row[state.idx.status] = it.status;
      row[state.idx.imei] = it.imeiBaru;
      if (state.idx.tglDatang >= 0) row[state.idx.tglDatang] = tgl;
    });
    return log;
  }

  function toCSV(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        c = String(c == null ? '' : c);
        return /[",\n;]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(',');
    }).join('\r\n');
  }

  const api = { digits: digits, last5: last5, parseTable: parseTable, mapUnits: mapUnits, classify: classify, planConfirm: planConfirm, applyPlan: applyPlan, toCSV: toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CekUnit = api;
})(typeof window !== 'undefined' ? window : this);

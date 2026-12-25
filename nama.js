/* PindaiDok — nama file otomatis dari teks hasil pindai (OCR halaman pertama, diproses di HP) */
'use strict';
const NamaOtomatis = (() => {
  const JENIS = /^(surat|undangan|laporan|berita acara|daftar|jadwal|kisi[- ]kisi|soal|naskah|modul|rencana|program|jurnal|notulen|notula|kwitansi|kuitansi|nota|faktur|invoice|sertifikat|piagam|ijazah|rapor|raport|formulir|proposal|pengumuman|absensi|presensi|kartu|akta|akte|kutipan akta|rekap|rekapitulasi|keputusan|petunjuk|pedoman|perjanjian|pakta|tanda terima|bukti|lembar|instrumen|silabus|analisis|memo|disposisi|sppd|biodata|daftar riwayat|materi|ulangan|penilaian|asesmen|sumatif)\b/i;
  const KOP = /^(pemerintah|pemkab|provinsi|kabupaten|kota |kecamatan|dinas|kementerian|republik|yayasan|korwil|koordinator|unit pelaksana|uptd?\b|sekolah dasar|sd |sdn |sdit|mi |smp|sma|smk|npsn|nss|alamat|jalan|jln|jl\b|kode pos|akreditasi|e-?mail|email|website|telp|telepon|nomor|no\b|lampiran|lamp\b|kepada|yth|tanggal|di\b|assalam|dengan hormat)|@|www\.|https?:/i;
  const SINGKAT = new Set(['SPPD','SPT','SK','SD','SDN','SMP','SMA','TK','PAUD','PAI','PJOK','BMR','SAS','ASAS','STS','ATP','TP','CP','KKTP','LKPD','RPP','PPPK','PNS','ASN','BOS','BOSP','KTP','KK','NPWP','BPJS','MBG','KKG','UKS','PPDB','SPMB','RKAS','DNT','WFH','IPAS','IPA','IPS','NIP','II','III','IV','VI']);
  const KECIL = new Set(['dan','di','ke','dari','untuk','atau','yang','pada','dengan','dalam','oleh','bagi','tentang']);

  const rapi = s => s.replace(/[|_~=<>«»“”"{}\[\]*•]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—.,:;']+|[\s\-–—.,:;'(]+$/g, '');
  const hurufBesar = s => { const h = s.replace(/[^A-Za-z]/g, ''); return h.length > 3 && h.replace(/[^A-Z]/g, '').length / h.length > 0.8; };
  function huruf(s) {
    const semua = hurufBesar(s);
    return s.split(' ').map((k, i) => {
      const inti = k.replace(/[^A-Za-z]/g, '');
      if (SINGKAT.has(inti) || (!semua && /[A-Z].*[A-Z]/.test(inti))) return k;
      const r = k.toLowerCase();
      return i && KECIL.has(r) ? r : r.replace(/(^|[-/(])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    }).join(' ');
  }
  function potong(s, n = 55) { if (s.length <= n) return s; const p = s.slice(0, n + 1); return rapi(p.slice(0, p.lastIndexOf(' ') > 20 ? p.lastIndexOf(' ') : n)); }

  /* baris: [{text, conf, h}] dari atas ke bawah (h = tinggi huruf). Mengembalikan judul, atau '' bila tidak yakin. */
  function judul(baris) {
    const B = baris.map(b => ({ t: rapi(b.text || ''), conf: b.conf == null ? 100 : b.conf, h: b.h || 0 }))
      .filter(b => b.conf >= 55 && b.t.replace(/[^A-Za-z]/g, '').length >= 3);
    if (!B.length) return '';
    const semua = B.map(b => b.t).join('\n');
    // Kartu identitas: jenisnya saja, tanpa nama atau nomor orang
    if (/kartu keluarga/i.test(semua)) return 'Kartu Keluarga';
    if (/\bNIK\b/.test(semua) && /(berlaku hingga|gol\.? ?darah|kewarganegaraan)/i.test(semua)) return 'KTP';
    const tinggi = B.map(b => b.h).sort((a, b) => a - b), med = tinggi[tinggi.length >> 1];
    const wajar = b => b.t.split(' ').length <= 14;
    // 1. Baris judul: diawali jenis dokumen, huruf besar atau lebih tinggi dari teks biasa
    const j = B.find(b => JENIS.test(b.t) && wajar(b) && (hurufBesar(b.t) || b.h > med * 1.25));
    if (j) {
      let t = j.t; const s = B[B.indexOf(j) + 1];
      if (t.split(' ').length <= 2 && s && hurufBesar(s.t) && !KOP.test(s.t) && wajar(s)) t += ' ' + s.t;
      return potong(huruf(t.replace(/\s*\b(nomor|no)\b\s*[.:].*$/i, '')));
    }
    // 2. Surat dinas: isi baris Hal / Perihal
    for (const b of B) { const m = b.t.match(/^(?:perihal|hal)\s*[:;.]\s*(.{4,})$/i); if (m) return potong(huruf(rapi(m[1]))); }
    // 3. Baris yang jelas lebih besar daripada teks lain, bukan kop
    const c = B.filter(b => !KOP.test(b.t) && wajar(b) && b.conf >= 70 && b.t.replace(/[^A-Za-z]/g, '').length >= 5 && b.h > med * 1.3).sort((a, b) => b.h - a.h)[0];
    return c ? potong(huruf(c.t)) : '';
  }

  /* ---- OCR ---- */
  let skrip = null, pekerja = null, tidur = 0, antre = Promise.resolve();
  function siap() {
    if (pekerja) return pekerja;
    skrip = skrip || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/tess/tesseract.min.js'; s.onload = res; s.onerror = () => { skrip = null; rej(new Error('Pembaca teks tidak bisa dimuat')); }; document.head.appendChild(s); });
    pekerja = skrip.then(() => { const base = new URL('vendor/tess/', location.href).href;
      return Tesseract.createWorker('ind', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: false, cacheMethod: 'none', workerBlobURL: false }); });
    pekerja.catch(() => { pekerja = null; });
    return pekerja;
  }
  async function baca(kanvas) {
    clearTimeout(tidur);
    const w = await siap();
    try {
      const { data } = await w.recognize(kanvas, {}, { text: true, blocks: true });
      const L = data.lines || (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines));
      return judul(L.map(l => ({ text: l.text, conf: l.confidence, h: (l.rowAttributes && (l.rowAttributes.rowHeight || l.rowAttributes.row_height)) || l.bbox.y1 - l.bbox.y0 })));
    } finally { tidur = setTimeout(() => { const p = pekerja; pekerja = null; p && p.then(x => x.terminate()).catch(() => {}); }, 45000); }   // bebaskan memori HP
  }
  return { judul, dariKanvas: k => (antre = antre.catch(() => {}).then(() => baca(k))) };
})();
if (typeof module !== 'undefined') module.exports = NamaOtomatis;

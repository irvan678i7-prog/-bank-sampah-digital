// ================================================================
// Laporan: PDF berdiagram dan Excel berformat, lengkap dengan logo
// sekolah. Semua dibuat langsung di browser, tanpa pustaka dari
// internet, jadi tetap bisa diunduh walau sinyal lemah.
// ================================================================
(function () {
  "use strict";

  // ---------- logo sekolah (icons/logo-sekolah.png)
  // Dimuat sekali sebelum laporan pertama dibuat. Kalau gagal dimuat,
  // laporan tetap jadi, hanya tanpa logo.
  const BERKAS_LOGO = "icons/logo-sekolah.png", PX_LOGO = 240;
  let LOGO = null, janjiLogo = null;
  function pakaiLogo(o) { LOGO = o && o.jpg && o.png ? o : null; }
  async function muatLogo() {
    const img = new Image();
    img.src = BERKAS_LOGO;
    await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = PX_LOGO;
    const g = c.getContext("2d");
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, PX_LOGO, PX_LOGO);   // PDF: JPEG di atas latar putih
    g.drawImage(img, 0, 0, PX_LOGO, PX_LOGO);
    const jpg = atob(c.toDataURL("image/jpeg", 0.92).split(",")[1]);
    const px = 168;                                                  // Excel: PNG transparan, cukup 2x ukuran tampil
    c.width = c.height = px;
    g.drawImage(img, 0, 0, px, px);
    const png = Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
    return { jpg, png, px: PX_LOGO };
  }
  function siapkan() {
    if (LOGO) return Promise.resolve();
    if (!janjiLogo) janjiLogo = muatLogo().then(pakaiLogo).catch(() => { janjiLogo = null; });
    return janjiLogo;
  }

  const HIJAU = "#1F6B4A", HIJAU_TUA = "#164F37", HIJAU_MUDA = "#7FB896", PUCAT = "#EAF3E4",
    KUNING = "#E8A93A", TEKS = "#16241C", ABU = "#4B5E53", GARIS = "#D5E3CC";
  const WARNA_JENIS = ["#1F6B4A", "#E8A93A", "#7FB896", "#3F7CAC", "#B5654A", "#8A6FB0", "#5A6B62"];

  const rupiah = (n) => "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
  const kg = (n, d) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: d == null ? 1 : d }) + " kg";
  const persen = (n) => (Math.round(n * 1000) / 10).toLocaleString("id-ID") + "%";
  const tglPendek = (d) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const tglPanjang = (d) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const tglJam = (d) => new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // ============================================================ dampak lingkungan
  // Angka perkiraan per kg sampah yang didaur ulang. Dipilih konservatif:
  //  co2   : kg emisi CO2 yang dicegah dibanding membuat bahan baru
  //  botol : jumlah botol plastik 600 ml (sekitar 25 g per botol)
  //  pohon : pohon yang tidak perlu ditebang (sekitar 17 pohon per ton kertas)
  // Kaca dicek lebih dulu: "Botol kaca" jangan sampai terhitung plastik karena kata "botol".
  const FAKTOR_DAMPAK = [
    { cocok: /kaca|beling/i, co2: 0.3 },
    { cocok: /plastik|botol|pet\b/i, co2: 1.5, botol: 40 },
    { cocok: /kardus|karton/i, co2: 1.0, pohon: 0.017 },
    { cocok: /kertas|koran|buku|majalah/i, co2: 1.0, pohon: 0.017 },
    { cocok: /logam|besi|kaleng|alumin|tembaga|seng/i, co2: 4.0 }
  ];
  // daftar: [{nama atau jenis, kg}] -> {kg, co2, botol, pohon}
  function dampak(daftar) {
    const h = { kg: 0, co2: 0, botol: 0, pohon: 0 };
    (daftar || []).forEach((x) => {
      // Baris riwayat punya "jenis" (nama = nama siswa); ringkasan per jenis punya "nama".
      const berat = Number(x.kg != null ? x.kg : x.berat_kg) || 0, nama = String(x.jenis || x.nama || "");
      const f = FAKTOR_DAMPAK.find((k) => k.cocok.test(nama)) || { co2: 0.5 };
      h.kg += berat; h.co2 += berat * f.co2; h.botol += berat * (f.botol || 0); h.pohon += berat * (f.pohon || 0);
    });
    h.botol = Math.round(h.botol);
    return h;
  }
  const angkaDampak = (n, d) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: d });
  function kalimatDampak(d) {
    if (!(d.co2 > 0)) return "";
    const bagian = [];
    if (d.botol >= 1) bagian.push(`${angkaDampak(d.botol, 0)} botol plastik`);
    if (d.pohon >= 0.05) bagian.push(`${angkaDampak(d.pohon, 1)} pohon`);
    return `Dampak lingkungan (perkiraan): mencegah sekitar ${angkaDampak(d.co2, d.co2 < 10 ? 1 : 0)} kg emisi CO2` +
      (bagian.length ? `, setara ${bagian.join(" dan ")}.` : ".");
  }

  // ============================================================ data laporan
  // Menyusun semua angka laporan sekali, dipakai layar Rekap, PDF, dan Excel.
  // Rentang waktu laporan. jenis: hari | minggu (Senin–Minggu) | bulan | tahun.
  // tanggal: hari mana saja di dalam periode yang diinginkan.
  const JENIS_PERIODE = { hari: "Harian", minggu: "Mingguan", bulan: "Bulanan", tahun: "Tahunan" };
  const tglKode = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function rentangPeriode(jenis, tanggal) {
    if (!JENIS_PERIODE[jenis]) jenis = "bulan";
    const t = new Date(tanggal.getFullYear(), tanggal.getMonth(), tanggal.getDate());
    let dari, sampai, periode, kode, pendek;
    if (jenis === "hari") {
      dari = t; sampai = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
      periode = t.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      pendek = t.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      kode = tglKode(t);
    } else if (jenis === "minggu") {
      dari = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7));
      sampai = new Date(dari.getFullYear(), dari.getMonth(), dari.getDate() + 7);
      const akhir = new Date(sampai.getFullYear(), sampai.getMonth(), sampai.getDate() - 1);
      const sama = dari.getMonth() === akhir.getMonth(), samaTh = dari.getFullYear() === akhir.getFullYear();
      periode = sama
        ? `${dari.getDate()}–${akhir.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`
        : `${dari.toLocaleDateString("id-ID", samaTh ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" })} – ${akhir.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`;
      kode = tglKode(dari) + "-sd-" + tglKode(akhir);
    } else if (jenis === "tahun") {
      dari = new Date(t.getFullYear(), 0, 1); sampai = new Date(t.getFullYear() + 1, 0, 1);
      periode = "Tahun " + t.getFullYear(); kode = String(t.getFullYear());
    } else {
      dari = new Date(t.getFullYear(), t.getMonth(), 1); sampai = new Date(t.getFullYear(), t.getMonth() + 1, 1);
      periode = dari.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
      kode = `${dari.getFullYear()}-${String(dari.getMonth() + 1).padStart(2, "0")}`;
    }
    return { jenis, nama: JENIS_PERIODE[jenis], dari, sampai, periode, pendek: pendek || periode, kodePeriode: JENIS_PERIODE[jenis] + "-" + kode };
  }

  // Pembagian grafik: hari → tanpa grafik, minggu → 7 hari, bulan → per minggu, tahun → 12 bulan.
  function bagianPeriode(jenis, dari, sampai) {
    const b = [], isi = (o) => b.push({ ...o, kg: 0, nilai: 0, setoran: 0 });
    if (jenis === "minggu") {
      for (let i = 0; i < 7; i++) {
        const d = new Date(dari.getFullYear(), dari.getMonth(), dari.getDate() + i);
        const tgl = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
        isi({ label: d.toLocaleDateString("id-ID", { weekday: "long" }), pendek: d.toLocaleDateString("id-ID", { weekday: "short" }), rentang: tgl,
          lengkap: d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" }) });
      }
      return { satuan: "hari", judul: "Per hari", kolom: "Hari", bagian: b, indeks: (w) => Math.round((new Date(w.getFullYear(), w.getMonth(), w.getDate()) - dari) / 864e5) };
    }
    if (jenis === "tahun") {
      for (let i = 0; i < 12; i++) {
        const d = new Date(dari.getFullYear(), i, 1);
        isi({ label: d.toLocaleDateString("id-ID", { month: "long" }), pendek: d.toLocaleDateString("id-ID", { month: "short" }), rentang: String(dari.getFullYear()),
          lengkap: d.toLocaleDateString("id-ID", { month: "long", year: "numeric" }) });
      }
      return { satuan: "bulan", judul: "Per bulan", kolom: "Bulan", bagian: b, indeks: (w) => w.getMonth() };
    }
    if (jenis === "bulan") {
      const hariAkhir = new Date(sampai - 1).getDate(), bulanPendek = dari.toLocaleDateString("id-ID", { month: "short" });
      for (let i = 0; i * 7 < hariAkhir; i++) {
        const a = i * 7 + 1, z = Math.min(hariAkhir, a + 6);
        isi({ label: "Minggu " + (i + 1), pendek: "Mg " + (i + 1), rentang: `${a}–${z} ${bulanPendek}`, lengkap: `Minggu ${i + 1} (${a}–${z} ${bulanPendek})` });
      }
      return { satuan: "minggu", judul: "Per minggu", kolom: "Minggu", bagian: b, indeks: (w) => Math.floor((w.getDate() - 1) / 7) };
    }
    return { satuan: "", judul: "", kolom: "", bagian: b, indeks: () => -1 };
  }

  function susun(o) {
    const { setoran, penarikan, saldo, cfg } = o;
    const per = rentangPeriode(o.jenis || "bulan", o.dari);
    const { dari, sampai } = per;
    const totalKg = setoran.reduce((a, r) => a + r.berat_kg, 0);
    const totalNilai = setoran.reduce((a, r) => a + r.nilai, 0);
    const totalTarik = penarikan.reduce((a, r) => a + r.nilai, 0);
    // Siswa dikenali dari NIS, jadi dua siswa bernama sama di kelas yang sama tidak tergabung.
    const idSiswa = (r) => r.nis ? "n:" + r.nis : "k:" + r.nama + "|" + r.kelas;
    const siswaSet = new Set(setoran.map(idSiswa));

    const rinci = bagianPeriode(per.jenis, dari, sampai), rincian = rinci.bagian;
    setoran.forEach((r) => {
      const i = rinci.indeks(new Date(r.waktu));
      if (!rincian.length || !(i >= 0)) return;
      const m = rincian[Math.min(rincian.length - 1, i)];
      m.kg += r.berat_kg; m.nilai += r.nilai; m.setoran++;
    });

    function kelompok(kunci) {
      const m = new Map();
      setoran.forEach((r) => {
        const k = kunci(r);
        const x = m.get(k) || { nama: k, kg: 0, nilai: 0, setoran: 0, siswa: new Set(), contoh: r };
        x.kg += r.berat_kg; x.nilai += r.nilai; x.setoran++; x.siswa.add(idSiswa(r));
        m.set(k, x);
      });
      return Array.from(m.values()).map(({ contoh, ...x }) => ({ ...x, contoh, siswa: x.siswa.size, porsi: totalKg ? x.kg / totalKg : 0 }))
        .sort((a, b) => b.kg - a.kg);
    }
    const tanpaContoh = ({ contoh, ...x }) => x;
    const perJenis = kelompok((r) => r.jenis).map((x, i) => ({ ...tanpaContoh(x), warna: WARNA_JENIS[i % WARNA_JENIS.length] }));
    const perKelas = kelompok((r) => r.kelas).map(tanpaContoh);
    const perSiswa = kelompok(idSiswa).map((x) => ({ ...tanpaContoh(x), nama: x.contoh.nama, kelas: x.contoh.kelas, nis: x.contoh.nis || "" }));

    const dampakPeriode = dampak(perJenis);
    const sorotan = [];
    if (perJenis.length) sorotan.push(`${perJenis[0].nama} paling banyak terkumpul: ${kg(perJenis[0].kg)} (${persen(perJenis[0].porsi)} dari total).`);
    if (perKelas.length) sorotan.push(`Kelas ${perKelas[0].nama} paling aktif dengan ${kg(perKelas[0].kg)} dari ${perKelas[0].siswa} siswa.`);
    const mgSibuk = rincian.slice().sort((a, b) => b.kg - a.kg)[0];
    if (mgSibuk && mgSibuk.kg > 0) sorotan.push(`${mgSibuk.lengkap} adalah ${rinci.satuan} tersibuk: ${kg(mgSibuk.kg)} dari ${mgSibuk.setoran} setoran.`);
    if (perSiswa.length) sorotan.push(`Penabung teratas: ${perSiswa[0].nama} (${perSiswa[0].kelas}) dengan ${kg(perSiswa[0].kg)}.`);
    sorotan.push(penarikan.length
      ? `Penarikan periode ini ${rupiah(totalTarik)} (${penarikan.length} kali). Total saldo seluruh siswa saat ini ${rupiah(saldo.reduce((a, s) => a + s.saldo, 0))}.`
      : `Belum ada penarikan pada periode ini. Total saldo seluruh siswa saat ini ${rupiah(saldo.reduce((a, s) => a + s.saldo, 0))}.`);
    if (kalimatDampak(dampakPeriode)) sorotan.push(kalimatDampak(dampakPeriode));

    return {
      sekolah: cfg.NAMA_SEKOLAH || "Sekolah", program: cfg.NAMA_PROGRAM || "Tabungan Hijau", lokasi: cfg.LOKASI || "",
      periode: per.periode, kodePeriode: per.kodePeriode, jenis: per.jenis, namaJenis: per.nama,
      satuanRincian: rinci.satuan, judulRincian: rinci.judul, kolomRincian: rinci.kolom,
      dibuat: new Date(),
      ringkas: {
        totalKg, totalNilai, totalTarik, jumlahSetor: setoran.length, jumlahTarik: penarikan.length,
        siswaTerlibat: siswaSet.size, rataSetor: setoran.length ? totalKg / setoran.length : 0,
        saldoBeredar: saldo.reduce((a, s) => a + s.saldo, 0), jumlahSiswa: saldo.length
      },
      rincian, perJenis, perKelas, perSiswa, sorotan, dampak: dampakPeriode,
      setoran, penarikan, saldo: saldo.slice().sort((a, b) => b.saldo - a.saldo)
    };
  }

  // ============================================================ PDF mini
  const A4W = 595.28, A4H = 841.89, M = 36, LK = A4W - 2 * M;
  const LH = window.LEBAR_HURUF || { normal: [], tebal: [] };
  const KHUSUS = { 0x2013: 0x96, 0x2014: 0x97, 0x2022: 0x95, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x20AC: 0x80, 0x2212: 0x2D, 0x00A0: 0x20, 0x2248: 0x7E };
  function kode(ch) {
    const c = ch.codePointAt(0);
    if (KHUSUS[c] !== undefined) return KHUSUS[c];
    if ((c >= 32 && c <= 126) || (c >= 0xA0 && c <= 0xFF)) return c;
    return 63;
  }
  function lebar(s, size, tebal) {
    const t = tebal ? LH.tebal : LH.normal; let w = 0;
    for (const ch of String(s)) w += t[kode(ch) - 32] || 556;
    return w * size / 1000;
  }
  function potong(s, maks, size, tebal) {
    s = String(s);
    if (lebar(s, size, tebal) <= maks) return s;
    while (s.length > 1 && lebar(s + "…", size, tebal) > maks) s = s.slice(0, -1);
    return s.trimEnd() + "…";
  }
  function bungkus(s, maks, size, tebal) {
    const kata = String(s).split(/\s+/), baris = []; let cur = "";
    kata.forEach((k) => {
      const coba = cur ? cur + " " + k : k;
      if (lebar(coba, size, tebal) <= maks || !cur) cur = coba; else { baris.push(cur); cur = k; }
    });
    if (cur) baris.push(cur);
    return baris;
  }
  function escPdf(s) {
    let o = "";
    for (const ch of String(s)) {
      const k = kode(ch);
      if (k === 40 || k === 41 || k === 92) o += "\\" + String.fromCharCode(k);
      else if (k < 32 || k > 126) o += "\\" + k.toString(8).padStart(3, "0");
      else o += String.fromCharCode(k);
    }
    return o;
  }
  const f = (v) => (Math.round(v * 100) / 100).toString();
  const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => f(parseInt(h.substr(i, 2), 16) / 255)).join(" "); };

  function Pdf(judul) { this.judul = judul; this.halaman = []; this.ops = null; }
  Pdf.prototype = {
    baru() { this.ops = []; this.halaman.push(this.ops); },
    o(s) { this.ops.push(s); },
    kotak(x, y, w, h, warna, r) {
      this.o(rgb(warna) + " rg");
      const Y = A4H - y - h;
      if (!r) { this.o(`${f(x)} ${f(Y)} ${f(w)} ${f(h)} re f`); return; }
      const k = 0.5523 * r;
      this.o(`${f(x + r)} ${f(Y)} m ${f(x + w - r)} ${f(Y)} l ${f(x + w - r + k)} ${f(Y)} ${f(x + w)} ${f(Y + r - k)} ${f(x + w)} ${f(Y + r)} c ` +
        `${f(x + w)} ${f(Y + h - r)} l ${f(x + w)} ${f(Y + h - r + k)} ${f(x + w - r + k)} ${f(Y + h)} ${f(x + w - r)} ${f(Y + h)} c ` +
        `${f(x + r)} ${f(Y + h)} l ${f(x + r - k)} ${f(Y + h)} ${f(x)} ${f(Y + h - r + k)} ${f(x)} ${f(Y + h - r)} c ` +
        `${f(x)} ${f(Y + r)} l ${f(x)} ${f(Y + r - k)} ${f(x + r - k)} ${f(Y)} ${f(x + r)} ${f(Y)} c h f`);
    },
    garis(x1, y1, x2, y2, warna, tebal) {
      this.o(`${rgb(warna)} RG ${f(tebal || 0.6)} w ${f(x1)} ${f(A4H - y1)} m ${f(x2)} ${f(A4H - y2)} l S`);
    },
    teks(s, x, y, opt) {
      opt = opt || {};
      const size = opt.size || 10, tebal = !!opt.tebal;
      const str = opt.maks ? potong(s, opt.maks, size, tebal) : String(s);
      const w = lebar(str, size, tebal);
      const tx = opt.rata === "kanan" ? x - w : opt.rata === "tengah" ? x - w / 2 : x;
      this.o(`BT /${tebal ? "F2" : "F1"} ${f(size)} Tf ${rgb(opt.warna || TEKS)} rg ${f(tx)} ${f(A4H - y)} Td (${escPdf(str)}) Tj ET`);
      return w;
    },
    lingkaran(cx, cy, r, warna) { this.irisan(cx, cy, 0, r, 0, Math.PI * 2, warna); },
    // Logo sekolah, dipotong bulat. x,y = pojok kiri atas, s = sisi (pt).
    logo(x, y, s) {
      if (!LOGO) return false;
      this.pakaiLogo = true;
      const r = s / 2, cx = x + r, cy = A4H - y - r, k = 0.5523 * r;
      const bulat = `${f(cx + r)} ${f(cy)} m ${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c ` +
        `${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c ` +
        `${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ` +
        `${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c h`;
      this.o(`q ${bulat} W n ${f(s)} 0 0 ${f(s)} ${f(x)} ${f(A4H - y - s)} cm /Logo Do Q`);
      return true;
    },
    // irisan donat; sudut dari atas searah jarum jam
    irisan(cx, cy, r0, r1, a0, a1, warna) {
      const Y = A4H - cy;
      const p = (r, a) => [cx + r * Math.sin(a), Y + r * Math.cos(a)];
      const busur = (r, a, b) => {
        const n = Math.max(1, Math.ceil(Math.abs(b - a) / (Math.PI / 2))), d = (b - a) / n, k = 4 / 3 * Math.tan(d / 4);
        let s = "";
        for (let i = 0; i < n; i++) {
          const t1 = a + i * d, t2 = t1 + d, [x1, y1] = p(r, t1), [x2, y2] = p(r, t2);
          s += `${f(x1 + k * r * Math.cos(t1))} ${f(y1 - k * r * Math.sin(t1))} ${f(x2 - k * r * Math.cos(t2))} ${f(y2 + k * r * Math.sin(t2))} ${f(x2)} ${f(y2)} c `;
        }
        return s;
      };
      const [sx, sy] = p(r1, a0);
      let path = `${f(sx)} ${f(sy)} m ` + busur(r1, a0, a1);
      if (r0 > 0) { const [ix, iy] = p(r0, a1); path += `${f(ix)} ${f(iy)} l ` + busur(r0, a1, a0); }
      else path += `${f(cx)} ${f(Y)} l `;
      this.o(`${rgb(warna)} rg ${path}h f`);
    },
    hasil() {
      const objs = [null, null];
      const tambah = (s) => { objs.push(s); return objs.length; };
      const f1 = tambah("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = tambah("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      let gambar = "";
      if (this.pakaiLogo && LOGO) {
        const im = tambah(`<< /Type /XObject /Subtype /Image /Width ${LOGO.px} /Height ${LOGO.px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${LOGO.jpg.length} >>\nstream\n${LOGO.jpg}\nendstream`);
        gambar = ` /XObject << /Logo ${im} 0 R >>`;
      }
      const kids = this.halaman.map((ops) => {
        const isi = ops.join("\n");
        const c = tambah(`<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`);
        return tambah(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4W} ${A4H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${gambar} >> /Contents ${c} 0 R >>`);
      });
      objs[0] = "<< /Type /Catalog /Pages 2 0 R >>";
      objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
      const info = tambah(`<< /Title (${escPdf(this.judul)}) /Producer (Bank Sampah Digital) >>`);
      let out = "%PDF-1.4\n%âãÏÓ\n";
      const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
      const b = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 0xff;
      return new Blob([b], { type: "application/pdf" });
    }
  };

  // ---------- potongan desain yang dipakai bersama
  function kop(pdf, atas, judul, baris2, baris3) {
    pdf.kotak(0, 0, A4W, 128, HIJAU);
    pdf.lingkaran(A4W - 34, 22, 86, "#24764F");
    pdf.lingkaran(A4W - 150, 104, 18, "#24764F");
    let tx = M + 54;
    if (LOGO) {
      pdf.lingkaran(M + 30, 64, 32, "#FFFFFF");
      pdf.logo(M + 1, 35, 58);
      tx = M + 76;
    } else {
      pdf.kotak(M, 34, 40, 40, "#FFFFFF", 10);
      pdf.lingkaran(M + 20, 53, 12, HIJAU_MUDA);
      pdf.garis(M + 20, 45, M + 20, 63, "#FFFFFF", 2);
      pdf.garis(M + 20, 55, M + 14, 50, "#FFFFFF", 2);
      pdf.garis(M + 20, 59, M + 26, 54, "#FFFFFF", 2);
      pdf.lingkaran(M + 31, 66, 5, KUNING);
    }
    const maks = LK - (tx - M) - 6;
    pdf.teks(atas, tx, 42, { size: 8.5, tebal: true, warna: "#BFE0CC" });
    pdf.teks(judul, tx, 65, { size: 19, tebal: true, warna: "#FFFFFF", maks });
    pdf.teks(baris2, tx, 84, { size: 10.5, warna: "#E3F1E8", maks });
    pdf.teks(baris3, tx, 102, { size: 8.5, warna: "#BFE0CC", maks });
    pdf.kotak(0, 128, A4W, 4, KUNING);
  }
  function kopKecil(pdf, teks) {
    pdf.kotak(0, 0, A4W, 34, HIJAU);
    let tx = M;
    if (LOGO) { pdf.lingkaran(M + 12, 17, 13, "#FFFFFF"); pdf.logo(M + 0.5, 5.5, 23); tx = M + 32; }
    pdf.teks(teks, tx, 21, { size: 9, tebal: true, warna: "#FFFFFF", maks: LK - (tx - M) });
    pdf.kotak(0, 34, A4W, 2.5, KUNING);
  }
  function kakiHalaman(pdf, kiri) {
    const n = pdf.halaman.length;
    pdf.halaman.forEach((ops, i) => {
      pdf.ops = ops;
      pdf.garis(M, A4H - 34, A4W - M, A4H - 34, GARIS, 0.6);
      pdf.teks(kiri, M, A4H - 20, { size: 7.5, warna: ABU, maks: LK - 90 });
      pdf.teks(`Halaman ${i + 1} dari ${n}`, A4W - M, A4H - 20, { size: 7.5, warna: ABU, rata: "kanan" });
    });
  }
  // Judul bagian + awal tabel harus muat bersama; kalau tidak, pindah halaman.
  function judulTabel(pdf, st, judul, sub) {
    if (st.y + (sub ? 24 : 14) + 4 + 19 + 17 * 3 > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 62; }
    st.y = judulBagian(pdf, st.y, judul, sub) + 4;
  }
  function judulBagian(pdf, y, judul, sub) {
    pdf.teks(judul, M, y, { size: 12.5, tebal: true, warna: TEKS });
    if (sub) pdf.teks(sub, M, y + 13, { size: 8.5, warna: ABU });
    return y + (sub ? 24 : 14);
  }
  function kartu(pdf, x, y, w, h, label, nilai, sub, aksen) {
    pdf.kotak(x, y, w, h, aksen ? HIJAU : PUCAT, 8);
    pdf.teks(label, x + 12, y + 18, { size: 8, warna: aksen ? "#D6EBDD" : ABU, maks: w - 24 });
    pdf.teks(nilai, x + 12, y + 41, { size: 16, tebal: true, warna: aksen ? "#FFFFFF" : HIJAU, maks: w - 20 });
    if (sub) pdf.teks(sub, x + 12, y + 57, { size: 7.5, warna: aksen ? "#D6EBDD" : ABU, maks: w - 24 });
  }
  function langkahRapi(maks) {
    if (maks <= 0) return 1;
    const kasar = maks / 4, p = Math.pow(10, Math.floor(Math.log10(kasar))), n = kasar / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  // Tabel berhalaman: kepala diulang di halaman baru.
  function tabel(pdf, st, kolom, baris, opt) {
    opt = opt || {};
    const tinggi = 17, ukuran = 8.5;
    const kepala = () => {
      pdf.kotak(M, st.y, LK, tinggi + 2, HIJAU, 4);
      let x = M;
      kolom.forEach((k) => {
        const tx = k.rata === "kanan" ? x + k.lebar - 6 : x + 6;
        pdf.teks(k.judul, tx, st.y + 12.5, { size: 8, tebal: true, warna: "#FFFFFF", rata: k.rata === "kanan" ? "kanan" : undefined, maks: k.lebar - 10 });
        x += k.lebar;
      });
      st.y += tinggi + 2;
    };
    const cukup = (h) => { if (st.y + h > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 58; if (opt.lanjut) { pdf.teks(opt.lanjut, M, st.y, { size: 9, tebal: true, warna: ABU }); st.y += 10; } kepala(); } };
    if (st.y + tinggi * 3 > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 58; }
    kepala();
    baris.forEach((r, i) => {
      cukup(tinggi);
      if (i % 2 === 1) pdf.kotak(M, st.y, LK, tinggi, "#F4F8F1");
      let x = M;
      kolom.forEach((k) => {
        const v = k.ambil(r, i);
        const tx = k.rata === "kanan" ? x + k.lebar - 6 : x + 6;
        pdf.teks(v, tx, st.y + 11.8, { size: ukuran, tebal: !!k.tebal, warna: k.warna ? k.warna(r) : TEKS, rata: k.rata === "kanan" ? "kanan" : undefined, maks: k.lebar - 10 });
        x += k.lebar;
      });
      st.y += tinggi;
    });
    if (opt.total) {
      cukup(tinggi + 4);
      pdf.kotak(M, st.y + 2, LK, tinggi + 2, PUCAT, 4);
      let x = M;
      kolom.forEach((k, i) => {
        const v = opt.total[i];
        if (v) pdf.teks(v, k.rata === "kanan" ? x + k.lebar - 6 : x + 6, st.y + 14.5, { size: 8.5, tebal: true, warna: HIJAU, rata: k.rata === "kanan" ? "kanan" : undefined, maks: k.lebar - 10 });
        x += k.lebar;
      });
      st.y += tinggi + 4;
    }
    st.y += 18;
  }

  // ---------- diagram
  function grafikRincian(pdf, lap, y) {
    const x0 = M + 34, x1 = A4W - M, atas = y, bawah = y + 128, rapat = lap.rincian.length > 8;
    const maks = Math.max(...lap.rincian.map((m) => m.kg), 0.001);
    const langkah = langkahRapi(maks), puncak = Math.max(langkah * Math.ceil(maks / langkah), langkah);
    for (let v = 0; v <= puncak + 1e-9; v += langkah) {
      const gy = bawah - (v / puncak) * (bawah - atas);
      pdf.garis(x0, gy, x1, gy, v === 0 ? "#9DB8A7" : "#E3ECDD", v === 0 ? 1 : 0.6);
      pdf.teks(v.toLocaleString("id-ID"), x0 - 6, gy + 3, { size: 7.5, warna: ABU, rata: "kanan" });
    }
    const slot = (x1 - x0) / lap.rincian.length, bw = Math.min(58, slot * 0.56);
    const tertinggi = lap.rincian.reduce((a, m, i) => (m.kg > lap.rincian[a].kg ? i : a), 0);
    lap.rincian.forEach((m, i) => {
      const cx = x0 + slot * i + slot / 2, h = (m.kg / puncak) * (bawah - atas);
      if (h > 0.5) pdf.kotak(cx - bw / 2, bawah - h, bw, h, i === tertinggi ? KUNING : HIJAU, Math.min(5, h / 2));
      // 12 batang (tahunan) terlalu sempit untuk "12,5 kg": cukup angkanya saja.
      pdf.teks(rapat ? (Math.round(m.kg * 10) / 10).toLocaleString("id-ID") : kg(m.kg), cx, bawah - h - 5, { size: rapat ? 7.5 : 8, tebal: true, warna: i === tertinggi ? "#8A5A00" : HIJAU, rata: "tengah" });
      pdf.teks(rapat ? m.pendek : m.label, cx, bawah + 13, { size: 8, tebal: true, warna: TEKS, rata: "tengah" });
      if (!rapat) pdf.teks(m.rentang, cx, bawah + 24, { size: 7, warna: ABU, rata: "tengah" });
    });
    return bawah + 32;
  }
  function donat(pdf, lap, x, y) {
    const cx = x + 66, cy = y + 70, r1 = 62, r0 = 38;
    let a = 0;
    if (!lap.perJenis.length) pdf.irisan(cx, cy, r0, r1, 0, Math.PI * 2, "#E3ECDD");
    lap.perJenis.forEach((j) => {
      const b = a + j.porsi * Math.PI * 2;
      pdf.irisan(cx, cy, r0, r1, a, Math.max(a + 0.001, b - (lap.perJenis.length > 1 ? 0.025 : 0)), j.warna);
      a = b;
    });
    pdf.teks(kg(lap.ringkas.totalKg), cx, cy + 2, { size: 11, tebal: true, warna: HIJAU, rata: "tengah" });
    pdf.teks("total", cx, cy + 13, { size: 7.5, warna: ABU, rata: "tengah" });
    let ly = y + 22;
    lap.perJenis.slice(0, 6).forEach((j) => {
      pdf.kotak(x + 146, ly - 7.5, 9, 9, j.warna, 2);
      pdf.teks(j.nama, x + 160, ly, { size: 8.5, tebal: true, maks: 52 });
      pdf.teks(persen(j.porsi), x + 248, ly, { size: 8.5, tebal: true, warna: HIJAU, rata: "kanan" });
      pdf.teks(kg(j.kg) + " · " + rupiah(j.nilai), x + 160, ly + 10, { size: 7, warna: ABU, maks: 90 });
      ly += 25;
    });
  }
  function batangKelas(pdf, lap, x, y, w) {
    const data = lap.perKelas.slice(0, 6), maks = Math.max(...data.map((k) => k.kg), 0.001);
    let by = y + 14;
    data.forEach((k, i) => {
      pdf.teks(k.nama, x, by + 8, { size: 8.5, tebal: true, maks: 46 });
      const lb = w - 50 - 56, bw = Math.max(3, (k.kg / maks) * lb);
      pdf.kotak(x + 50, by, lb, 11, "#EEF3EA", 5.5);
      pdf.kotak(x + 50, by, bw, 11, i === 0 ? KUNING : HIJAU_MUDA, 5.5);
      pdf.teks(kg(k.kg), x + w, by + 8.5, { size: 8.5, tebal: true, warna: HIJAU, rata: "kanan" });
      pdf.teks(`${k.siswa} siswa · ${k.setoran} setoran`, x + 50, by + 20, { size: 6.8, warna: ABU });
      by += 25;
    });
    if (!data.length) pdf.teks("Belum ada data.", x, by + 8, { size: 8.5, warna: ABU });
  }

  // penyusun: {nama, peran} akun yang mengunduh laporan; namanya otomatis
  // tercetak di kolom tanda tangan.
  function pdfLaporan(lap, penyusun) {
    const pdf = new Pdf(`Laporan Bank Sampah ${lap.sekolah} ${lap.periode}`);
    const r = lap.ringkas;
    pdf.baru();
    kop(pdf, "LAPORAN BANK SAMPAH DIGITAL", lap.sekolah, `Program ${lap.program} · Laporan ${lap.namaJenis.toLowerCase()} · ${lap.periode}`,
      `Dibuat ${tglJam(lap.dibuat)} · ${r.jumlahSiswa} siswa terdaftar`);

    const kw = (LK - 3 * 10) / 4, ky = 150;
    kartu(pdf, M, ky, kw, 68, "Total sampah anorganik", kg(r.totalKg), `rata-rata ${kg(r.rataSetor, 2)} per setoran`, true);
    kartu(pdf, M + (kw + 10), ky, kw, 68, "Jumlah setoran", r.jumlahSetor.toLocaleString("id-ID") + " kali", `oleh ${r.siswaTerlibat} siswa`);
    kartu(pdf, M + 2 * (kw + 10), ky, kw, 68, "Nilai tabungan tercipta", rupiah(r.totalNilai), "masuk ke saldo siswa");
    kartu(pdf, M + 3 * (kw + 10), ky, kw, 68, "Penarikan saldo", rupiah(r.totalTarik), `${r.jumlahTarik} kali penarikan`);

    // sorotan
    let sy = ky + 84;
    const barisSorot = [];
    lap.sorotan.forEach((s) => bungkus(s, LK - 44, 8.8).forEach((b, i) => barisSorot.push({ b, awal: i === 0 })));
    const hs = 30 + barisSorot.length * 12.5;
    pdf.kotak(M, sy, LK, hs, "#FFF6E3", 8);
    pdf.teks("Sorotan periode ini", M + 14, sy + 18, { size: 9.5, tebal: true, warna: "#6B4400" });
    let ty = sy + 33;
    barisSorot.forEach((x) => {
      if (x.awal) pdf.lingkaran(M + 19, ty - 3, 2.4, KUNING);
      pdf.teks(x.b, M + 28, ty, { size: 8.8, warna: TEKS });
      ty += 12.5;
    });

    let y = sy + hs + 24;
    if (lap.rincian.length) {
      y = judulBagian(pdf, y, "Sampah terkumpul " + lap.judulRincian.toLowerCase(), `Berat dalam kilogram. Batang kuning menandai ${lap.satuanRincian} tersibuk.`);
      y = grafikRincian(pdf, lap, y + 8) + 18;
    }

    const kolomKiri = M, kolomKanan = M + 282;
    judulBagian(pdf, y, "Komposisi jenis sampah");
    pdf.teks("Kelas paling aktif", kolomKanan, y, { size: 12.5, tebal: true });
    donat(pdf, lap, kolomKiri, y + 12);
    batangKelas(pdf, lap, kolomKanan, y + 8, LK - 282);

    // halaman berikutnya: tabel
    const st = { y: 0, kopKecil: `Laporan Bank Sampah · ${lap.sekolah} · ${lap.periode}` };
    pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 62;
    judulTabel(pdf, st, "Penabung teratas", "Diurutkan dari berat sampah terbanyak pada periode ini.");
    tabel(pdf, st, [
      { judul: "#", lebar: 26, ambil: (_, i) => String(i + 1), tebal: true },
      { judul: "Nama", lebar: 190, ambil: (s) => s.nama, tebal: true },
      { judul: "Kelas", lebar: 70, ambil: (s) => s.kelas },
      { judul: "Setoran", lebar: 65, ambil: (s) => s.setoran + "x", rata: "kanan" },
      { judul: "Berat", lebar: 80, ambil: (s) => kg(s.kg, 2), rata: "kanan" },
      { judul: "Nilai", lebar: LK - 431, ambil: (s) => rupiah(s.nilai), rata: "kanan", warna: () => HIJAU }
    ], lap.perSiswa.slice(0, 10));

    judulTabel(pdf, st, "Rincian setoran", `${r.jumlahSetor} setoran pada ${lap.periode}.`);
    tabel(pdf, st, [
      { judul: "No", lebar: 26, ambil: (_, i) => String(i + 1) },
      { judul: "Tanggal", lebar: 88, ambil: (s) => tglJam(s.waktu) },
      { judul: "Nama", lebar: 116, ambil: (s) => s.nama, tebal: true },
      { judul: "Kelas", lebar: 44, ambil: (s) => s.kelas },
      { judul: "Jenis", lebar: 52, ambil: (s) => s.jenis },
      { judul: "Berat", lebar: 56, ambil: (s) => kg(s.berat_kg, 2), rata: "kanan" },
      { judul: "Nilai", lebar: 64, ambil: (s) => rupiah(s.nilai), rata: "kanan" },
      { judul: "Dicatat oleh", lebar: LK - 446, ambil: (s) => s.petugas || "-" }
    ], lap.setoran, { total: ["", "", "Total", "", "", kg(r.totalKg, 2), rupiah(r.totalNilai), ""], lanjut: "Rincian setoran (lanjutan)" });

    if (lap.penarikan.length) {
      judulTabel(pdf, st, "Rincian penarikan saldo", `${r.jumlahTarik} penarikan pada ${lap.periode}.`);
      tabel(pdf, st, [
        { judul: "No", lebar: 26, ambil: (_, i) => String(i + 1) },
        { judul: "Tanggal", lebar: 88, ambil: (s) => tglJam(s.waktu) },
        { judul: "Nama", lebar: 122, ambil: (s) => s.nama, tebal: true },
        { judul: "Kelas", lebar: 44, ambil: (s) => s.kelas },
        { judul: "Keterangan", lebar: 92, ambil: (s) => s.keterangan || "-" },
        { judul: "Jumlah", lebar: 70, ambil: (s) => rupiah(s.nilai), rata: "kanan", warna: () => "#B3261E" },
        { judul: "Dicatat oleh", lebar: LK - 442, ambil: (s) => s.petugas || "-" }
      ], lap.penarikan, { total: ["", "", "Total", "", "", rupiah(r.totalTarik), ""], lanjut: "Rincian penarikan (lanjutan)" });
    }

    judulTabel(pdf, st, "Saldo seluruh siswa", `Posisi saldo saat laporan dibuat (${tglPendek(lap.dibuat)}).`);
    tabel(pdf, st, [
      { judul: "No", lebar: 30, ambil: (_, i) => String(i + 1) },
      { judul: "Nama", lebar: 150, ambil: (s) => s.nama, tebal: true },
      { judul: "Kelas", lebar: 52, ambil: (s) => s.kelas },
      { judul: "Total sampah", lebar: 76, ambil: (s) => kg(s.total_kg, 2), rata: "kanan" },
      { judul: "Total setoran", lebar: 76, ambil: (s) => rupiah(s.total_nilai), rata: "kanan" },
      { judul: "Ditarik", lebar: 66, ambil: (s) => rupiah(s.total_tarik), rata: "kanan" },
      { judul: "Saldo", lebar: LK - 450, ambil: (s) => rupiah(s.saldo), rata: "kanan", warna: () => HIJAU }
    ], lap.saldo, { total: ["", "Total", "", kg(lap.saldo.reduce((a, s) => a + s.total_kg, 0), 2),
      rupiah(lap.saldo.reduce((a, s) => a + s.total_nilai, 0)), rupiah(lap.saldo.reduce((a, s) => a + s.total_tarik, 0)), rupiah(r.saldoBeredar)],
      lanjut: "Saldo seluruh siswa (lanjutan)" });

    // tanda tangan: diberi jarak dari tabel, tempat & tanggal, nama penyusun otomatis
    const jarak = 34, tinggiTtd = 112, lebarTtd = 200;
    if (st.y + jarak + tinggiTtd > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 50; }
    const tx = A4W - M - lebarTtd, yt = st.y + jarak;
    const jabatan = penyusun && penyusun.peran === "petugas" ? "Petugas Bank Sampah" : "Guru Pendamping Bank Sampah";
    pdf.teks(`${lap.lokasi ? lap.lokasi + ", " : ""}${tglPanjang(lap.dibuat)}`, tx, yt, { size: 9.5, maks: lebarTtd });
    pdf.teks(jabatan, tx, yt + 15, { size: 9.5, maks: lebarTtd });
    const nama = penyusun && penyusun.nama ? String(penyusun.nama) : "";
    if (nama) pdf.teks(nama, tx, yt + 82, { size: 10, tebal: true, maks: lebarTtd });
    pdf.garis(tx, yt + 87, tx + lebarTtd, yt + 87, "#9DB8A7", 0.8);
    if (!nama) pdf.teks("Nama dan tanda tangan", tx, yt + 99, { size: 7.5, warna: ABU });

    kakiHalaman(pdf, `Bank Sampah Digital · ${lap.sekolah} · Laporan ${lap.periode}`);
    return pdf.hasil();
  }

  // Buku tabungan untuk satu siswa
  function pdfBukuTabungan(o) {
    const { siswa, riwayat, level, cfg } = o;
    const sekolah = cfg.NAMA_SEKOLAH || "Sekolah";
    const pdf = new Pdf(`Buku Tabungan Sampah ${siswa.nama}`);
    pdf.baru();
    kop(pdf, "BUKU TABUNGAN SAMPAH", siswa.nama, `Kelas ${siswa.kelas} · NIS ${siswa.nis} · ${sekolah}`, `Dicetak ${tglJam(new Date())} · Program ${cfg.NAMA_PROGRAM || "Tabungan Hijau"}`);
    const kw = (LK - 3 * 10) / 4, ky = 150;
    kartu(pdf, M, ky, kw, 68, "Saldo saat ini", rupiah(siswa.saldo), "siap ditarik lewat admin", true);
    kartu(pdf, M + (kw + 10), ky, kw, 68, "Sampah disetor", kg(siswa.total_kg, 2), `${riwayat.filter((r) => r.tipe === "setor").length} kali setor`);
    kartu(pdf, M + 2 * (kw + 10), ky, kw, 68, "Total tabungan", rupiah(siswa.total_nilai), "dari semua setoran");
    kartu(pdf, M + 3 * (kw + 10), ky, kw, 68, "Sudah ditarik", rupiah(siswa.total_tarik), `${riwayat.filter((r) => r.tipe === "tarik").length} kali tarik`);

    let y = 246;
    pdf.kotak(M, y, LK, 54, PUCAT, 8);
    pdf.teks("Level penabung", M + 14, y + 18, { size: 8.5, warna: ABU });
    pdf.teks(level.nama, M + 14, y + 38, { size: 15, tebal: true, warna: HIJAU });
    const bx = M + 170, bw = LK - 184;
    pdf.kotak(bx, y + 24, bw, 10, "#FFFFFF", 5);
    pdf.kotak(bx, y + 24, Math.max(10, bw * level.progres), 10, KUNING, 5);
    pdf.teks(level.berikut ? `${kg(level.kurang, 1)} lagi menuju ${level.berikut}` : "Level tertinggi tercapai!", bx, y + 48, { size: 8, warna: ABU });

    const st = { y: y + 80, kopKecil: `Buku Tabungan Sampah · ${siswa.nama} · ${sekolah}` };
    judulTabel(pdf, st, "Riwayat transaksi", "Setoran menambah saldo, penarikan mengurangi saldo.");
    // Dihitung mundur dari saldo sekarang, supaya tetap benar walau
    // riwayat yang dimuat tidak sampai ke transaksi paling awal.
    let berjalan = Number(siswa.saldo) || 0;
    const urut = riwayat.slice().sort((a, b) => new Date(b.waktu) - new Date(a.waktu)).map((r) => {
      const baris = { ...r, saldoBerjalan: berjalan };
      berjalan -= r.tipe === "tarik" ? -r.nilai : r.nilai;
      return baris;
    });
    tabel(pdf, st, [
      { judul: "Tanggal", lebar: 100, ambil: (r) => tglJam(r.waktu) },
      { judul: "Transaksi", lebar: 150, ambil: (r) => r.tipe === "tarik" ? "Penarikan" + (r.keterangan ? " · " + r.keterangan : "") : "Setor " + r.jenis, tebal: true },
      { judul: "Berat", lebar: 70, ambil: (r) => r.tipe === "tarik" ? "-" : kg(r.berat_kg, 2), rata: "kanan" },
      { judul: "Masuk / Keluar", lebar: 100, ambil: (r) => (r.tipe === "tarik" ? "− " : "+ ") + rupiah(r.nilai), rata: "kanan", warna: (r) => r.tipe === "tarik" ? "#B3261E" : HIJAU },
      { judul: "Saldo", lebar: LK - 420, ambil: (r) => rupiah(r.saldoBerjalan), rata: "kanan", tebal: true }
    ], urut, { lanjut: "Riwayat transaksi (lanjutan)" });
    kakiHalaman(pdf, `Bank Sampah Digital · ${sekolah}`);
    return pdf.hasil();
  }

  // Laporan per kelas untuk wali kelas. Tiap kelas mulai di halaman baru,
  // jadi satu berkas "semua kelas" bisa langsung dicetak dan dibagikan.
  function pdfKelas(lap, daftarKelas, penyusun) {
    // Setoran dicocokkan ke siswa lewat NIS; bila NIS tidak ada, lewat nama + kelas.
    const per = new Map();
    const tambah = (k, r) => {
      const x = per.get(k) || { setor: 0, kg: 0, nilai: 0 };
      x.setor++; x.kg += Number(r.berat_kg) || 0; x.nilai += Number(r.nilai) || 0; per.set(k, x);
    };
    lap.setoran.forEach((r) => { if (r.nis) tambah("n:" + r.nis, r); tambah("k:" + r.nama + "|" + r.kelas, r); });
    const ambilPer = (s) => (s.nis && per.get("n:" + s.nis)) || per.get("k:" + s.nama + "|" + s.kelas);
    const satu = daftarKelas.length === 1;
    const pdf = new Pdf(satu ? `Laporan Bank Sampah Kelas ${daftarKelas[0]} ${lap.periode}` : `Laporan Bank Sampah per Kelas ${lap.periode}`);
    const kosong = { setor: 0, kg: 0, nilai: 0 };

    daftarKelas.forEach((kelas) => {
      const baris = lap.saldo.filter((s) => s.kelas === kelas)
        .sort((a, b) => String(a.nama).localeCompare(String(b.nama), "id"))
        .map((s) => ({ ...s, p: ambilPer(s) || kosong }));
      const n = baris.length, aktif = baris.filter((s) => s.p.setor > 0);
      const jumlah = (f) => baris.reduce((a, s) => a + (Number(f(s)) || 0), 0);
      const kgPeriode = jumlah((s) => s.p.kg), nilaiPeriode = jumlah((s) => s.p.nilai), setorPeriode = jumlah((s) => s.p.setor);
      const saldoKelas = jumlah((s) => s.saldo);

      pdf.baru();
      kop(pdf, "LAPORAN KELAS · BANK SAMPAH DIGITAL", `Kelas ${kelas}`, `${lap.sekolah} · Periode ${lap.periode}`,
        `Dibuat ${tglJam(lap.dibuat)} · ${n} siswa · untuk wali kelas`);
      const kw = (LK - 3 * 10) / 4, ky = 150;
      kartu(pdf, M, ky, kw, 68, "Sampah kelas periode ini", kg(kgPeriode, 2), `${setorPeriode} kali setor`, true);
      kartu(pdf, M + (kw + 10), ky, kw, 68, "Siswa yang menyetor", `${aktif.length} dari ${n}`, n ? persen(aktif.length / n) + " siswa kelas" : "");
      kartu(pdf, M + 2 * (kw + 10), ky, kw, 68, "Nilai tabungan periode ini", rupiah(nilaiPeriode), "masuk ke saldo siswa");
      kartu(pdf, M + 3 * (kw + 10), ky, kw, 68, "Saldo kelas saat ini", rupiah(saldoKelas), "total saldo seluruh siswa");

      const st = { y: 246, kopKecil: `Laporan Kelas ${kelas} · ${lap.sekolah} · ${lap.periode}` };
      judulTabel(pdf, st, "Daftar siswa", `Setoran selama ${lap.periode}; total sampah dan saldo dihitung sampai laporan dibuat.`);
      const redup = (s) => (s.p.setor ? TEKS : ABU);
      tabel(pdf, st, [
        { judul: "No", lebar: 24, ambil: (_, i) => String(i + 1) },
        { judul: "Nama", lebar: 130, ambil: (s) => s.nama, tebal: true },
        { judul: "NIS", lebar: 56, ambil: (s) => s.nis || "-" },
        { judul: "Setor", lebar: 46, ambil: (s) => (s.p.setor ? s.p.setor + "x" : "-"), rata: "kanan", warna: redup },
        { judul: "Berat", lebar: 60, ambil: (s) => (s.p.setor ? kg(s.p.kg, 2) : "-"), rata: "kanan", warna: redup },
        { judul: "Nilai", lebar: 70, ambil: (s) => (s.p.setor ? rupiah(s.p.nilai) : "-"), rata: "kanan", warna: redup },
        { judul: "Total kg", lebar: 60, ambil: (s) => kg(s.total_kg, 1), rata: "kanan" },
        { judul: "Saldo", lebar: LK - 446, ambil: (s) => rupiah(s.saldo), rata: "kanan", warna: () => HIJAU, tebal: true }
      ], baris, {
        total: ["", "Total", "", setorPeriode + "x", kg(kgPeriode, 2), rupiah(nilaiPeriode), kg(jumlah((s) => s.total_kg), 1), rupiah(saldoKelas)],
        lanjut: `Daftar siswa kelas ${kelas} (lanjutan)`
      });

      // Siswa yang belum menyetor: bahan wali kelas untuk mengajak menabung.
      const belum = baris.filter((s) => !s.p.setor).map((s) => s.nama);
      const catatan = belum.length
        ? `Belum menyetor pada ${lap.periode} (${belum.length} siswa): ${belum.join(", ")}.`
        : `Semua siswa kelas ${kelas} sudah menyetor pada ${lap.periode}. Terima kasih!`;
      const garisCatatan = bungkus(catatan, LK - 28, 8.8);
      const hc = 18 + garisCatatan.length * 12.5;
      if (st.y + hc > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 58; }
      pdf.kotak(M, st.y - 6, LK, hc, belum.length ? "#FFF6E3" : PUCAT, 8);
      let ty = st.y + 10;
      garisCatatan.forEach((g) => { pdf.teks(g, M + 14, ty, { size: 8.8, warna: TEKS }); ty += 12.5; });
      st.y += hc;

      // Tanda tangan: wali kelas (kiri) dan penyusun (kanan).
      const jarak = 30, tinggiTtd = 112, lebarTtd = 200;
      if (st.y + jarak + tinggiTtd > A4H - 50) { pdf.baru(); kopKecil(pdf, st.kopKecil); st.y = 50; }
      const yt = st.y + jarak, kanan = A4W - M - lebarTtd;
      pdf.teks("Mengetahui,", M, yt, { size: 9.5 });
      pdf.teks(`Wali Kelas ${kelas}`, M, yt + 15, { size: 9.5, maks: lebarTtd });
      pdf.garis(M, yt + 87, M + lebarTtd, yt + 87, "#9DB8A7", 0.8);
      pdf.teks("Nama dan tanda tangan", M, yt + 99, { size: 7.5, warna: ABU });
      const jabatan = penyusun && penyusun.peran === "petugas" ? "Petugas Bank Sampah" : "Guru Pendamping Bank Sampah";
      pdf.teks(`${lap.lokasi ? lap.lokasi + ", " : ""}${tglPanjang(lap.dibuat)}`, kanan, yt, { size: 9.5, maks: lebarTtd });
      pdf.teks(jabatan, kanan, yt + 15, { size: 9.5, maks: lebarTtd });
      const nama = penyusun && penyusun.nama ? String(penyusun.nama) : "";
      if (nama) pdf.teks(nama, kanan, yt + 82, { size: 10, tebal: true, maks: lebarTtd });
      pdf.garis(kanan, yt + 87, kanan + lebarTtd, yt + 87, "#9DB8A7", 0.8);
      if (!nama) pdf.teks("Nama dan tanda tangan", kanan, yt + 99, { size: 7.5, warna: ABU });
    });

    kakiHalaman(pdf, `Bank Sampah Digital · ${lap.sekolah} · Laporan kelas ${lap.periode}`);
    return pdf.hasil();
  }

  // ============================================================ ZIP & XLSX mini
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(berkas) {
    const enc = new TextEncoder(), bagian = [], pusat = []; let offset = 0;
    berkas.forEach(({ nama, isi }) => {
      const n = enc.encode(nama), d = typeof isi === "string" ? enc.encode(isi) : isi, c = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 33, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true);
      h.setUint32(22, d.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      bagian.push(new Uint8Array(h.buffer), n, d);
      const p = new DataView(new ArrayBuffer(46));
      p.setUint32(0, 0x02014b50, true); p.setUint16(4, 20, true); p.setUint16(6, 20, true); p.setUint16(8, 0x0800, true);
      p.setUint16(10, 0, true); p.setUint16(12, 0, true); p.setUint16(14, 33, true); p.setUint32(16, c, true);
      p.setUint32(20, d.length, true); p.setUint32(24, d.length, true); p.setUint16(28, n.length, true);
      p.setUint32(42, offset, true);
      pusat.push(new Uint8Array(p.buffer), n);
      offset += 30 + n.length + d.length;
    });
    const ukuranPusat = pusat.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, berkas.length, true); e.setUint16(10, berkas.length, true);
    e.setUint32(12, ukuranPusat, true); e.setUint32(16, offset, true);
    return new Blob([...bagian, ...pusat, new Uint8Array(e.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const xml = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const kolomHuruf = (c) => { let s = ""; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
  const ref = (r, c) => kolomHuruf(c) + (r + 1);
  const serialExcel = (d) => { d = new Date(d); return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) - Date.UTC(1899, 11, 30)) / 864e5; };

  function Gaya() {
    this.font = ['<font><sz val="10.5"/><color rgb="FF16241C"/><name val="Calibri"/><family val="2"/></font>'];
    this.fill = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    this.border = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    this.fmt = []; this.xf = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']; this.cache = {};
  }
  Gaya.prototype.id = function (o) {
    o = o || {};
    const kunci = JSON.stringify(o);
    if (this.cache[kunci] !== undefined) return this.cache[kunci];
    const masuk = (arr, s) => { let i = arr.indexOf(s); if (i < 0) { arr.push(s); i = arr.length - 1; } return i; };
    const hex = (h) => "FF" + h.replace("#", "").toUpperCase();
    const fontId = masuk(this.font, `<font>${o.b ? "<b/>" : ""}${o.i ? "<i/>" : ""}<sz val="${o.sz || 10.5}"/><color rgb="${hex(o.warna || TEKS)}"/><name val="Calibri"/><family val="2"/></font>`);
    const fillId = o.bg ? masuk(this.fill, `<fill><patternFill patternType="solid"><fgColor rgb="${hex(o.bg)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const g = o.garis ? `<left style="thin"><color rgb="${hex(GARIS)}"/></left><right style="thin"><color rgb="${hex(GARIS)}"/></right><top style="thin"><color rgb="${hex(GARIS)}"/></top><bottom style="thin"><color rgb="${hex(GARIS)}"/></bottom>` : "<left/><right/><top/><bottom/>";
    const borderId = masuk(this.border, `<border>${g}<diagonal/></border>`);
    let fmtId = 0;
    if (o.fmt) { let i = this.fmt.indexOf(o.fmt); if (i < 0) { this.fmt.push(o.fmt); i = this.fmt.length - 1; } fmtId = 164 + i; }
    const horizontal = o.inden ? "left" : o.rata;
    const rata = horizontal || o.wrap || o.tengahV ? `<alignment${horizontal ? ` horizontal="${horizontal}"` : ""} vertical="center"${o.inden ? ` indent="${o.inden}"` : ""}${o.wrap ? ' wrapText="1"' : ""}/>` : "";
    this.xf.push(`<xf numFmtId="${fmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${rata ? ' applyAlignment="1">' + rata + "</xf>" : "/>"}`);
    return (this.cache[kunci] = this.xf.length - 1);
  };
  Gaya.prototype.xml = function () {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      (this.fmt.length ? `<numFmts count="${this.fmt.length}">${this.fmt.map((f2, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f2)}"/>`).join("")}</numFmts>` : "") +
      `<fonts count="${this.font.length}">${this.font.join("")}</fonts><fills count="${this.fill.length}">${this.fill.join("")}</fills>` +
      `<borders count="${this.border.length}">${this.border.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="${this.xf.length}">${this.xf.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  };

  function Lembar(nama) {
    this.nama = nama; this.sel = {}; this.tinggi = {}; this.lebar = []; this.gabung = []; this.cf = [];
    this.beku = 0; this.filter = null; this.judulCetak = 0; this.kaki = ""; this.logo = false;
  }
  // Teks kaki halaman Excel: "&" harus ditulis "&&".
  const kakiExcel = (s) => String(s).replace(/&/g, "&&");
  Lembar.prototype.isi = function (r, c, v, s) { this.sel[r] = this.sel[r] || {}; this.sel[r][c] = { v, s }; };
  Lembar.prototype.xml = function () {
    const barisXml = Object.keys(this.sel).map(Number).sort((a, b) => a - b).map((r) => {
      const sel = Object.keys(this.sel[r]).map(Number).sort((a, b) => a - b).map((c) => {
        const { v, s } = this.sel[r][c], at = ` r="${ref(r, c)}"${s ? ` s="${s}"` : ""}`;
        if (v == null || v === "") return `<c${at}/>`;
        if (typeof v === "object" && v.f) return `<c${at}><f>${xml(v.f)}</f>${v.v != null ? `<v>${v.v}</v>` : ""}</c>`;
        if (v instanceof Date) return `<c${at}><v>${serialExcel(v)}</v></c>`;
        if (typeof v === "number") return `<c${at}><v>${isFinite(v) ? v : 0}</v></c>`;
        return `<c${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }).join("");
      const ht = this.tinggi[r] ? ` ht="${this.tinggi[r]}" customHeight="1"` : "";
      return `<row r="${r + 1}"${ht}>${sel}</row>`;
    }).join("");
    const pane = this.beku ? `<pane ySplit="${this.beku}" topLeftCell="A${this.beku + 1}" activePane="bottomLeft" state="frozen"/>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetPr><tabColor rgb="FF1F6B4A"/><pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>` +
      (this.lebar.length ? `<cols>${this.lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "") +
      `<sheetData>${barisXml}</sheetData>` +
      (this.filter ? `<autoFilter ref="${this.filter}"/>` : "") +
      (this.gabung.length ? `<mergeCells count="${this.gabung.length}">${this.gabung.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "") +
      this.cf.map((c, i) => `<conditionalFormatting sqref="${c.ref}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF${c.warna.replace("#", "")}"/></dataBar></cfRule></conditionalFormatting>`).join("") +
      `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>` +
      (this.kaki ? `<headerFooter><oddFooter>${xml(`&L&8${kakiExcel(this.kaki)}&R&8Halaman &P dari &N`)}</oddFooter></headerFooter>` : "") +
      (this.logo ? `<drawing r:id="rId1"/>` : "") + `</worksheet>`;
  };
  // Logo di pojok kanan kop: menempel di kolom terakhir, rata kanan.
  const EMU = 9525, SISI_LOGO = 84;
  function gambarLogo(l) {
    const kolom = l.lebar.length - 1, lebarPx = Math.round((l.lebar[kolom] || 15) * 7 + 5);
    const geser = Math.max(0, lebarPx - SISI_LOGO - 10);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<xdr:oneCellAnchor><xdr:from><xdr:col>${kolom}</xdr:col><xdr:colOff>${geser * EMU}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${8 * EMU}</xdr:rowOff></xdr:from>` +
      `<xdr:ext cx="${SISI_LOGO * EMU}" cy="${SISI_LOGO * EMU}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo sekolah" descr="Logo sekolah"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
      `<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SISI_LOGO * EMU}" cy="${SISI_LOGO * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>` +
      `<xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
  }
  function bukuKerja(lembar, gaya) {
    const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const awal = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
    const pakaiLogo = !!LOGO;
    lembar.forEach((l) => { l.logo = pakaiLogo; });
    const nama = (l) => `'${xml(l.nama).replace(/'/g, "''")}'`;
    const absolut = (ref) => ref.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
    const definisi = lembar.map((l, i) =>
      (l.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${nama(l)}!${absolut(l.filter)}</definedName>` : "") +
      (l.judulCetak ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${nama(l)}!$${l.judulCetak}:$${l.judulCetak}</definedName>` : "")).join("");
    const berkas = [
      { nama: "[Content_Types].xml", isi: `${awal}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${pakaiLogo ? '<Default Extension="png" ContentType="image/png"/>' : ""}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` + (pakaiLogo ? `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : "")).join("")}</Types>` },
      { nama: "_rels/.rels", isi: `${awal}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { nama: "xl/workbook.xml", isi: `${awal}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${lembar.map((l, i) => `<sheet name="${xml(l.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${definisi ? `<definedNames>${definisi}</definedNames>` : ""}<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>` },
      { nama: "xl/_rels/workbook.xml.rels", isi: `${awal}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${lembar.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
      { nama: "xl/styles.xml", isi: gaya.xml() }
    ].concat(lembar.map((l, i) => ({ nama: `xl/worksheets/sheet${i + 1}.xml`, isi: l.xml() })));
    if (pakaiLogo) {
      berkas.push({ nama: "xl/media/logo.png", isi: LOGO.png });
      lembar.forEach((l, i) => {
        berkas.push({ nama: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, isi: `${awal}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing${i + 1}.xml"/></Relationships>` });
        berkas.push({ nama: `xl/drawings/drawing${i + 1}.xml`, isi: gambarLogo(l) });
        berkas.push({ nama: `xl/drawings/_rels/drawing${i + 1}.xml.rels`, isi: `${awal}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/image" Target="../media/logo.png"/></Relationships>` });
      });
    }
    return zip(berkas);
  }

  // Gaya dan potongan lembar yang dipakai bersama laporan & cadangan.
  // kopInfo: baris ketiga kop.
  function alatExcel(sekolah, kopInfo, kaki) {
    const g = new Gaya();
    const S = {
      judul: g.id({ b: 1, sz: 18, warna: "#FFFFFF", bg: HIJAU, tengahV: 1, inden: 1 }),
      sekolah: g.id({ b: 1, sz: 12.5, warna: "#FFFFFF", bg: HIJAU, tengahV: 1, inden: 1 }),
      info: g.id({ sz: 10, warna: "#E3F1E8", bg: HIJAU, tengahV: 1, inden: 1 }),
      kosong: g.id({ i: 1, sz: 10, warna: ABU, garis: 1, rata: "center", tengahV: 1 }),
      pita: g.id({ bg: KUNING }),
      bagian: g.id({ b: 1, sz: 13, warna: HIJAU }),
      ket: g.id({ i: 1, sz: 9.5, warna: ABU }),
      kepala: g.id({ b: 1, warna: "#FFFFFF", bg: HIJAU_TUA, garis: 1, rata: "center", tengahV: 1, wrap: 1 }),
      kpiLabel: g.id({ sz: 10, warna: ABU, bg: PUCAT, garis: 1, tengahV: 1 }),
      kpiKg: g.id({ b: 1, sz: 14, warna: HIJAU, bg: PUCAT, garis: 1, fmt: '#,##0.0 "kg"', tengahV: 1 }),
      kpiRp: g.id({ b: 1, sz: 14, warna: HIJAU, bg: PUCAT, garis: 1, fmt: '"Rp "#,##0', tengahV: 1 }),
      kpiAngka: g.id({ b: 1, sz: 14, warna: HIJAU, bg: PUCAT, garis: 1, fmt: "#,##0", tengahV: 1 }),
      sorot: g.id({ sz: 10.5, bg: "#FFF6E3", wrap: 1, tengahV: 1 }),
      sorotJudul: g.id({ b: 1, sz: 11, warna: "#6B4400", bg: "#FFF6E3" })
    };
    const sel = (z, tipe, tebal) => g.id({ garis: 1, bg: z ? "#F4F8F1" : undefined, b: tebal ? 1 : undefined, tengahV: 1,
      fmt: { kg: '#,##0.00 "kg"', rp: '"Rp "#,##0', pct: "0.0%", int: "#,##0", tgl: "dd mmm yyyy hh:mm" }[tipe],
      rata: tipe === "tengah" || tipe === "no" ? "center" : undefined, warna: tipe === "rp" && tebal ? HIJAU : undefined });
    const tot = (tipe) => g.id({ b: 1, garis: 1, bg: PUCAT, warna: HIJAU, tengahV: 1, fmt: { kg: '#,##0.00 "kg"', rp: '"Rp "#,##0', int: "#,##0", pct: "0.0%" }[tipe] });

    function kopLembar(l, kolom, judul) {
      const akhir = kolomHuruf(kolom - 1);
      l.isi(0, 0, judul, S.judul); l.tinggi[0] = 34;
      l.isi(1, 0, sekolah, S.sekolah); l.tinggi[1] = 22;
      l.isi(2, 0, kopInfo, S.info); l.tinggi[2] = 20;
      for (let c = 1; c < kolom; c++) { l.isi(0, c, "", S.judul); l.isi(1, c, "", S.sekolah); l.isi(2, c, "", S.info); }
      for (let c = 0; c < kolom; c++) l.isi(3, c, "", S.pita);
      l.tinggi[3] = 5;
      l.gabung.push(`A1:${akhir}1`, `A2:${akhir}2`, `A3:${akhir}3`);
      l.kaki = kaki;
    }
    function tabelX(l, baris0, kepala, data, tipe, total, teksKosong) {
      kepala.forEach((k, c) => l.isi(baris0, c, k, S.kepala));
      l.tinggi[baris0] = 22;
      data.forEach((d, i) => d.forEach((v, c) => l.isi(baris0 + 1 + i, c, v, sel(i % 2 === 1, tipe[c], tipe[c] === "tebal"))));
      let akhir = baris0 + data.length;
      if (!data.length) {
        akhir++;
        kepala.forEach((_, c) => l.isi(akhir, c, c ? "" : teksKosong || "Belum ada data pada periode ini.", S.kosong));
        l.gabung.push(`${ref(akhir, 0)}:${ref(akhir, kepala.length - 1)}`);
        l.tinggi[akhir] = 22;
      }
      if (total) {
        akhir++;
        total.forEach((t, c) => {
          let v = t;
          if (t === "SUM" && data.length) v = { f: `SUM(${ref(baris0 + 1, c)}:${ref(baris0 + data.length, c)})`, v: data.reduce((a, d) => a + (Number(d[c]) || 0), 0) };
          else if (t === "SUM") v = 0;
          l.isi(akhir, c, v, tot(tipe[c]));
        });
      }
      return akhir;
    }
    S.gaya = g;
    return { g, S, kopLembar, tabelX };
  }

  function excelLaporan(lap) {
    const r = lap.ringkas;
    const { g, S, kopLembar, tabelX } = alatExcel(lap.sekolah,
      `Program ${lap.program} · Laporan ${lap.namaJenis.toLowerCase()} · ${lap.periode} · Dibuat ${tglJam(lap.dibuat)}`, `Bank Sampah Digital · ${lap.sekolah} · ${lap.periode}`);

    // ---- Ringkasan
    const R = new Lembar("Ringkasan");
    R.lebar = [26, 17, 17, 15, 15, 15];
    kopLembar(R, 6, "LAPORAN BANK SAMPAH DIGITAL");
    let b = 5;
    R.isi(b, 0, "Ringkasan", S.bagian); b++;
    const kpi = [["Total sampah anorganik", r.totalKg, S.kpiKg], ["Rata-rata per setoran", r.rataSetor, S.kpiKg],
      ["Jumlah setoran", r.jumlahSetor, S.kpiAngka], ["Siswa terlibat", r.siswaTerlibat, S.kpiAngka],
      ["Nilai tabungan tercipta", r.totalNilai, S.kpiRp], ["Penarikan saldo", r.totalTarik, S.kpiRp], ["Total saldo seluruh siswa", r.saldoBeredar, S.kpiRp],
      ["Emisi CO2 dicegah (perkiraan)", Math.round((lap.dampak ? lap.dampak.co2 : 0) * 10) / 10, S.kpiKg]];
    kpi.forEach((k) => {
      R.isi(b, 0, k[0], S.kpiLabel); R.isi(b, 1, k[1], k[2]); R.isi(b, 2, "", k[2]);
      R.gabung.push(`B${b + 1}:C${b + 1}`);
      R.tinggi[b] = 24; b++;
    });
    b++;
    R.isi(b, 0, "Sorotan periode ini", S.sorotJudul); for (let c = 1; c < 6; c++) R.isi(b, c, "", S.sorotJudul);
    R.gabung.push(`A${b + 1}:F${b + 1}`); b++;
    lap.sorotan.forEach((s) => {
      R.isi(b, 0, "•  " + s, S.sorot); for (let c = 1; c < 6; c++) R.isi(b, c, "", S.sorot);
      R.gabung.push(`A${b + 1}:F${b + 1}`); R.tinggi[b] = 30; b++;
    });
    b++;
    R.isi(b, 0, "Komposisi jenis sampah", S.bagian); b++;
    R.isi(b, 0, "Kolom Porsi memakai batang data sebagai diagram.", S.ket); b++;
    const j0 = b;
    b = tabelX(R, b, ["Jenis sampah", "Berat", "Nilai", "Setoran", "Porsi"],
      lap.perJenis.map((j) => [j.nama, j.kg, j.nilai, j.setoran, j.porsi]), ["tebal", "kg", "rp", "int", "pct"], ["Total", "SUM", "SUM", "SUM", "SUM"]);
    if (lap.perJenis.length) R.cf.push({ ref: `E${j0 + 2}:E${j0 + 1 + lap.perJenis.length}`, warna: HIJAU_MUDA });
    b += 2;
    R.isi(b, 0, "Kelas paling aktif", S.bagian); b++;
    const k0 = b;
    b = tabelX(R, b, ["Kelas", "Berat", "Nilai", "Siswa", "Setoran", "Porsi"],
      lap.perKelas.map((k) => [k.nama, k.kg, k.nilai, k.siswa, k.setoran, k.porsi]), ["tebal", "kg", "rp", "int", "int", "pct"], ["Total", "SUM", "SUM", "SUM", "SUM", "SUM"]);
    if (lap.perKelas.length) R.cf.push({ ref: `F${k0 + 2}:F${k0 + 1 + lap.perKelas.length}`, warna: KUNING });
    b += 2;
    if (lap.rincian.length) {
      R.isi(b, 0, lap.judulRincian, S.bagian); b++;
      const m0 = b;
      b = tabelX(R, b, [lap.kolomRincian, lap.jenis === "tahun" ? "Tahun" : "Tanggal", "Berat", "Nilai", "Setoran"],
        lap.rincian.map((m) => [m.label, m.rentang, m.kg, m.nilai, m.setoran]), ["tebal", "teks", "kg", "rp", "int"], ["Total", "", "SUM", "SUM", "SUM"]);
      R.cf.push({ ref: `C${m0 + 2}:C${m0 + 1 + lap.rincian.length}`, warna: HIJAU_MUDA });
      b += 2;
    }
    R.isi(b, 0, "Penabung teratas", S.bagian); b++;
    tabelX(R, b, ["Nama", "Kelas", "Berat", "Nilai", "Setoran"],
      lap.perSiswa.slice(0, 10).map((s) => [s.nama, s.kelas, s.kg, s.nilai, s.setoran]), ["tebal", "teks", "kg", "rp", "int"]);

    // ---- Setoran
    const T = new Lembar("Setoran");
    T.lebar = [6, 19, 26, 10, 12, 13, 15, 20];
    kopLembar(T, 8, "RINCIAN SETORAN SAMPAH");
    T.beku = 5; T.judulCetak = 5;
    tabelX(T, 4, ["No", "Tanggal", "Nama", "Kelas", "Jenis", "Berat", "Nilai", "Dicatat oleh"],
      lap.setoran.map((s, i) => [i + 1, new Date(s.waktu), s.nama, s.kelas, s.jenis, s.berat_kg, s.nilai, s.petugas || "-"]),
      ["no", "tgl", "tebal", "teks", "teks", "kg", "rp", "teks"], ["", "", "Total", "", "", "SUM", "SUM", ""]);
    if (lap.setoran.length) T.filter = `A5:H${5 + lap.setoran.length}`;

    // ---- Penarikan
    const P = new Lembar("Penarikan");
    P.lebar = [6, 19, 26, 10, 26, 15, 20];
    kopLembar(P, 7, "RINCIAN PENARIKAN SALDO");
    P.beku = 5; P.judulCetak = 5;
    tabelX(P, 4, ["No", "Tanggal", "Nama", "Kelas", "Keterangan", "Jumlah", "Dicatat oleh"],
      lap.penarikan.map((s, i) => [i + 1, new Date(s.waktu), s.nama, s.kelas, s.keterangan || "-", s.nilai, s.petugas || "-"]),
      ["no", "tgl", "tebal", "teks", "teks", "rp", "teks"], ["", "", "Total", "", "", "SUM", ""]);
    if (lap.penarikan.length) P.filter = `A5:G${5 + lap.penarikan.length}`;

    // ---- Saldo
    const D = new Lembar("Saldo Siswa");
    D.lebar = [6, 26, 10, 12, 14, 16, 15, 16];
    kopLembar(D, 8, "SALDO SELURUH SISWA");
    D.beku = 5; D.judulCetak = 5;
    tabelX(D, 4, ["No", "Nama", "Kelas", "NIS", "Total sampah", "Total setoran", "Ditarik", "Saldo"],
      lap.saldo.map((s, i) => [i + 1, s.nama, s.kelas, s.nis || "", s.total_kg, s.total_nilai, s.total_tarik, s.saldo]),
      ["no", "tebal", "teks", "teks", "kg", "rp", "rp", "rp"], ["", "Total", "", "", "SUM", "SUM", "SUM", "SUM"]);
    if (lap.saldo.length) D.filter = `A5:H${5 + lap.saldo.length}`;
    if (lap.saldo.length) D.cf.push({ ref: `H6:H${5 + lap.saldo.length}`, warna: HIJAU_MUDA });

    return bukuKerja([R, T, P, D], g);
  }

  // Cadangan data -> Excel (Siswa, Setoran, Penarikan). c = baris tabel
  // cadangan beserta isi; jenisSekarang dipakai bila cadangan tidak
  // menyimpan daftar jenis sampah (cadangan siswa terhapus).
  function excelCadangan(c, cfg, jenisSekarang) {
    const isi = c.isi || {};
    const siswa = Array.isArray(isi.siswa) ? isi.siswa : isi.siswa ? [isi.siswa] : [];
    const setoran = isi.setoran || [], penarikan = isi.penarikan || [];
    const jenis = new Map((isi.jenis_sampah || jenisSekarang || []).map((j) => [Number(j.id), j.nama]));
    const perSiswa = new Map(siswa.map((x) => [x.id, x]));
    const sekolah = (cfg && cfg.NAMA_SEKOLAH) || "Sekolah";
    const waktu = (r) => new Date(r.dibuat_pada || r.waktu);
    const { S, kopLembar, tabelX } = alatExcel(sekolah, `Cadangan ${tglJam(c.dibuat_pada)} · ${c.keterangan || c.jenis}`,
      `Cadangan data Bank Sampah · ${sekolah} · ${tglJam(c.dibuat_pada)}`);
    const nm = (id, k) => (perSiswa.get(id) || {})[k] || "";
    const saldoSiswa = new Map();
    setoran.forEach((r) => saldoSiswa.set(r.siswa_id, (saldoSiswa.get(r.siswa_id) || 0) + (Number(r.nilai) || 0)));
    penarikan.forEach((r) => saldoSiswa.set(r.siswa_id, (saldoSiswa.get(r.siswa_id) || 0) - (Number(r.jumlah) || 0)));

    const A = new Lembar("Siswa");
    A.lebar = [6, 28, 12, 14, 10, 16];
    kopLembar(A, 6, "CADANGAN DATA · SISWA");
    A.beku = 5; A.judulCetak = 5;
    const urutSiswa = siswa.slice().sort((a, b) => String(a.nama).localeCompare(String(b.nama), "id"));
    tabelX(A, 4, ["No", "Nama", "Kelas", "NIS", "Aktif", "Saldo"],
      urutSiswa.map((x, i) => [i + 1, x.nama, x.kelas, x.nis || "", x.aktif === false ? "Tidak" : "Ya", saldoSiswa.get(x.id) || 0]),
      ["no", "tebal", "teks", "teks", "tengah", "rp"], ["", "Total", "", "", "", "SUM"], "Tidak ada data siswa.");
    if (urutSiswa.length) A.filter = `A5:F${5 + urutSiswa.length}`;

    const B = new Lembar("Setoran");
    B.lebar = [6, 19, 26, 10, 12, 12, 12, 13, 14, 20];
    kopLembar(B, 10, "CADANGAN DATA · SETORAN");
    B.beku = 5; B.judulCetak = 5;
    const urutSetor = setoran.slice().sort((a, b) => waktu(a) - waktu(b));
    tabelX(B, 4, ["No", "Tanggal", "Nama", "Kelas", "NIS", "Jenis", "Berat", "Harga/kg", "Nilai", "Dicatat oleh"],
      urutSetor.map((r, i) => [i + 1, waktu(r), nm(r.siswa_id, "nama"), nm(r.siswa_id, "kelas"), nm(r.siswa_id, "nis"),
        jenis.get(Number(r.jenis_id)) || "Jenis " + r.jenis_id, Number(r.berat_kg) || 0, Number(r.harga_per_kg) || 0, Number(r.nilai) || 0, r.petugas_nama || "-"]),
      ["no", "tgl", "tebal", "teks", "teks", "teks", "kg", "rp", "rp", "teks"], ["", "", "Total", "", "", "", "SUM", "", "SUM", ""], "Tidak ada setoran.");
    if (urutSetor.length) B.filter = `A5:J${5 + urutSetor.length}`;

    const C = new Lembar("Penarikan");
    C.lebar = [6, 19, 26, 10, 12, 14, 26, 20];
    kopLembar(C, 8, "CADANGAN DATA · PENARIKAN");
    C.beku = 5; C.judulCetak = 5;
    const urutTarik = penarikan.slice().sort((a, b) => waktu(a) - waktu(b));
    tabelX(C, 4, ["No", "Tanggal", "Nama", "Kelas", "NIS", "Jumlah", "Keterangan", "Dicatat oleh"],
      urutTarik.map((r, i) => [i + 1, waktu(r), nm(r.siswa_id, "nama"), nm(r.siswa_id, "kelas"), nm(r.siswa_id, "nis"),
        Number(r.jumlah) || 0, r.keterangan || "-", r.petugas_nama || "-"]),
      ["no", "tgl", "tebal", "teks", "teks", "rp", "teks", "teks"], ["", "", "Total", "", "", "SUM", "", ""], "Tidak ada penarikan.");
    if (urutTarik.length) C.filter = `A5:H${5 + urutTarik.length}`;
    return bukuKerja([A, B, C], S.gaya);
  }

  // ============================================================ kartu QR
  // Isi QR: "BANKSAMPAH:<NIS>". Dibaca kamera di menu Setor dan Tarik.
  const AWALAN_QR = "BANKSAMPAH:";
  function matriksQr(nis) {
    if (typeof window.qrcode !== "function") throw new Error("Pembuat QR belum dimuat.");
    const q = window.qrcode(0, "M"); q.addData(AWALAN_QR + String(nis)); q.make();
    const n = q.getModuleCount(), m = [];
    for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
    return m;
  }
  // Untuk layar: SVG tajam di ukuran berapa pun (tepi putih 4 modul).
  function svgQr(nis, label) {
    const m = matriksQr(nis), n = m.length, t = 4;
    let d = "";
    m.forEach((baris, r) => {
      for (let c = 0; c < n; c++) {
        if (!baris[c]) continue;
        let k = c; while (k + 1 < n && baris[k + 1]) k++;
        d += `M${c + t} ${r + t}h${k - c + 1}v1h-${k - c + 1}z`; c = k;
      }
    });
    return `<svg viewBox="0 0 ${n + 2 * t} ${n + 2 * t}" role="img" aria-label="${xml(label || "Kode QR")}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  }
  // Kartu ukuran KTP (85,6 x 54 mm), 8 kartu per halaman A4.
  function pdfKartu(daftar, cfg, judulDokumen) {
    const sekolah = (cfg && cfg.NAMA_SEKOLAH) || "Sekolah", program = (cfg && cfg.NAMA_PROGRAM) || "Tabungan Hijau";
    const KW = 242.65, KH = 153.07, CELAH = 18, PER = 8;
    const x0 = (A4W - (2 * KW + CELAH)) / 2, y0 = 66;
    const pdf = new Pdf(judulDokumen || "Kartu Bank Sampah");
    const siswa = daftar.filter((x) => x && x.nis);
    if (!siswa.length) throw new Error("Tidak ada siswa ber-NIS untuk dibuatkan kartu.");
    siswa.forEach((s, i) => {
      if (i % PER === 0) {
        pdf.baru();
        pdf.teks(judulDokumen || "Kartu Bank Sampah", M, 36, { size: 11, tebal: true, warna: HIJAU });
        pdf.teks("Gunting mengikuti tepi kartu. Tunjukkan kartu ini ke petugas setiap kali menyetor sampah.", M, 50, { size: 8, warna: ABU });
      }
      const k = i % PER, x = x0 + (k % 2) * (KW + CELAH), y = y0 + Math.floor(k / 2) * (KH + CELAH);
      pdf.kotak(x, y, KW, KH, "#BFD3C5", 11);
      pdf.kotak(x + 0.8, y + 0.8, KW - 1.6, KH - 1.6, "#FFFFFF", 10.3);
      pdf.kotak(x + 0.8, y + 0.8, KW - 1.6, 40, HIJAU, 10.3);
      pdf.kotak(x + 0.8, y + 30, KW - 1.6, 11.6, HIJAU);
      pdf.kotak(x + 0.8, y + 41.6, KW - 1.6, 2.4, KUNING);
      let tx = x + 12;
      if (LOGO) { pdf.lingkaran(x + 25, y + 21.5, 14.5, "#FFFFFF"); pdf.logo(x + 12, y + 8.5, 26); tx = x + 46; }
      pdf.teks("KARTU BANK SAMPAH", tx, y + 18, { size: 9, tebal: true, warna: "#FFFFFF", maks: KW - (tx - x) - 10 });
      pdf.teks(sekolah, tx, y + 31, { size: 7.3, warna: "#E3F1E8", maks: KW - (tx - x) - 10 });
      const sisi = 94, qx = x + KW - sisi - 10, qy = y + 51;
      const m = matriksQr(s.nis), n = m.length, mod = sisi / n;
      pdf.o(`${rgb("#111111")} rg`);
      m.forEach((baris, r) => {
        for (let c = 0; c < n; c++) {
          if (!baris[c]) continue;
          let e = c; while (e + 1 < n && baris[e + 1]) e++;
          pdf.o(`${f(qx + c * mod)} ${f(A4H - (qy + (r + 1) * mod))} ${f((e - c + 1) * mod + 0.05)} ${f(mod + 0.05)} re`);
          c = e;
        }
      });
      pdf.o("f");
      const lebarTeks = qx - x - 20;
      const baris = bungkus(s.nama, lebarTeks, 11.5, true).slice(0, 2);
      if (bungkus(s.nama, lebarTeks, 11.5, true).length > 2) baris[1] = potong(baris[1] + " …", lebarTeks, 11.5, true);
      baris.forEach((b, j) => pdf.teks(b, x + 12, y + 66 + j * 14, { size: 11.5, tebal: true, maks: lebarTeks }));
      const yb = y + 66 + baris.length * 14 + 4;
      pdf.teks("Kelas", x + 12, yb, { size: 7, warna: ABU });
      pdf.teks(s.kelas || "-", x + 12, yb + 10.5, { size: 9.5, tebal: true, warna: HIJAU, maks: lebarTeks });
      pdf.teks("NIS", x + 12, yb + 23, { size: 7, warna: ABU });
      pdf.teks(String(s.nis), x + 12, yb + 33.5, { size: 9.5, tebal: true, warna: HIJAU, maks: lebarTeks });
      pdf.teks(program, x + 12, y + KH - 7, { size: 6.5, warna: ABU, maks: lebarTeks });
    });
    kakiHalaman(pdf, `Kartu Bank Sampah · ${sekolah}`);
    return pdf.hasil();
  }

  function unduh(blob, nama) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  window.Laporan = { susun, rentangPeriode, siapkan, pakaiLogo, pdfLaporan, pdfBukuTabungan, pdfKelas, excelLaporan, excelCadangan, pdfKartu, svgQr,
    dampak, AWALAN_QR, unduh, WARNA_JENIS };
})();

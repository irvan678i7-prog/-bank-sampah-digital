(function () {
  "use strict";

  const CFG = window.APP_CONFIG || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupiah = (n) => "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
  const kg = (n) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " kg";
  const tgl = (d) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const angka = (s) => { const v = parseFloat(String(s || "").replace(/\s/g, "").replace(",", ".")); return isFinite(v) ? v : NaN; };
  const rupiahInput = (s) => parseInt(String(s || "").replace(/[^\d]/g, ""), 10);
  const NAMA_PERAN = { admin: "Admin", petugas: "Petugas", siswa: "Siswa" };
  const IKON_BATAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  const IKON_KAMERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h1.5M16 13v3h-3"/></svg>';
  const IKON_KELUAR = '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>';
  const IKON_UNDUH = '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>';

  // Memuat berkas skrip tambahan (pembuat/pembaca QR) hanya saat dibutuhkan.
  const skripTermuat = {};
  function muatSkrip(src) {
    if (!skripTermuat[src]) skripTermuat[src] = new Promise((ok, gagal) => {
      const el = document.createElement("script"); el.src = src; el.async = true;
      el.onload = () => ok();
      el.onerror = () => { delete skripTermuat[src]; el.remove(); gagal(new Error("Berkas pendukung gagal dimuat. Periksa koneksi internet lalu coba lagi.")); };
      document.head.appendChild(el);
    });
    return skripTermuat[src];
  }
  const siapQr = () => muatSkrip("vendor/qrcode.js");
  const fmtAngka = (n, d) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: d || 0 });

  // Getar singkat; hanya setelah pengguna menyentuh layar (aturan browser).
  function getar(pola) {
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(pola); } catch (e) { /* abaikan */ }
  }

  let api;
  let pengguna = null;
  let kilat = "";          // pesan sukses untuk halaman berikutnya
  const view = $("#view");

  // ------------------------------------------------------------ util UI
  let toastTimer;
  function toast(pesan, gagal) {
    const t = $("#toast");
    t.textContent = pesan;
    t.classList.toggle("gagal", !!gagal);
    t.classList.add("tampil");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("tampil"), 3500);
  }
  function tampil(html) { view.innerHTML = html; window.scrollTo(0, 0); hidupkan(); }

  // ------------------------------------------------------------ animasi & interaksi
  const kurangGerak = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  const formatJenis = (v, j) => j === "kg" ? kg(v) : j === "rp" ? rupiah(v) : Math.round(v).toLocaleString("id-ID");
  const angkaAnim = (v, j) => `<span data-angka="${Number(v) || 0}" data-jenis="${j}">${esc(formatJenis(v, j))}</span>`;
  function hidupkan(akar) {
    akar = akar || view;
    if (akar === view) {
      Array.from(view.children).forEach((el, i) => el.style.setProperty("--i", Math.min(i, 8)));
      view.classList.remove("masuk"); void view.offsetWidth; view.classList.add("masuk");
    }
    if (kurangGerak()) return;
    $$("[data-angka]", akar).forEach((el) => {
      const target = Number(el.dataset.angka), jenis = el.dataset.jenis, t0 = performance.now(), dur = 900;
      const langkah = (t) => {
        const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = formatJenis(jenis === "kg" ? Math.round(target * e * 10) / 10 : target * e, jenis);
        if (p < 1) requestAnimationFrame(langkah); else el.textContent = formatJenis(target, jenis);
      };
      requestAnimationFrame(langkah);
    });
  }
  const KERANGKA = `<div class="kerangka" role="status" aria-label="Memuat"><i style="height:22px;width:45%"></i><i style="height:30px;width:75%"></i>
    <i style="height:150px"></i><i style="height:52px"></i><i style="height:60px"></i><i style="height:60px"></i></div>`;
  function rayakan(judul, sub) {
    getar([20, 40, 20]);
    const d = document.createElement("div");
    d.className = "rayakan"; d.setAttribute("role", "status");
    let daun = "";
    if (!kurangGerak()) for (let i = 0; i < 14; i++) {
      daun += `<i class="daun" style="--x:${Math.round(Math.random() * 240 - 120)}px;--y:${Math.round(-80 - Math.random() * 140)}px;--r:${Math.round(Math.random() * 540)}deg;--d:${(Math.random() * 0.18).toFixed(2)}s;background:${["#7FB896", "#E8A93A", "#1F6B4A"][i % 3]}"></i>`;
    }
    d.innerHTML = `<div class="rayakan-kartu"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>
      <b>${esc(judul)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>${daun}`;
    document.body.appendChild(d);
    d.onclick = () => d.remove();
    setTimeout(() => d.classList.add("pergi"), 1600);
    setTimeout(() => d.remove(), 2000);
  }
  function sapaan() {
    const j = new Date().getHours();
    return j < 11 ? "Selamat pagi" : j < 15 ? "Selamat siang" : j < 18 ? "Selamat sore" : "Selamat malam";
  }
  const LEVEL = [
    { nama: "Bibit", min: 0, ikon: '<circle cx="12" cy="17" r="3"/><path d="M5 21h14"/>' },
    { nama: "Tunas", min: 5, ikon: '<path d="M12 21v-8"/><path d="M12 13c0-3 2-5 5-5 0 3-2 5-5 5zM12 15c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M5 21h14"/>' },
    { nama: "Pohon Muda", min: 15, ikon: '<path d="M12 21v-6"/><circle cx="12" cy="10" r="5"/><path d="M6 21h12"/>' },
    { nama: "Pohon Rindang", min: 30, ikon: '<path d="M12 21v-5"/><path d="M12 3l6 8h-3l4 5H5l4-5H6z"/>' },
    { nama: "Penjaga Hutan", min: 60, ikon: '<path d="M7 21v-4M17 21v-4M12 21v-6"/><path d="M7 7l3 5H4zM17 7l3 5h-6zM12 3l4 7H8z"/><path d="M3 21h18"/>' }
  ];
  function hitungLevel(totalKg) {
    let i = 0;
    LEVEL.forEach((l, k) => { if (totalKg >= l.min) i = k; });
    const cur = LEVEL[i], next = LEVEL[i + 1];
    return { indeks: i, nama: cur.nama, ke: i + 1, berikut: next ? next.nama : null,
      kurang: next ? Math.max(0, next.min - totalKg) : 0, progres: next ? (totalKg - cur.min) / (next.min - cur.min) : 1 };
  }
  async function unduhBuku(s, riwayat) {
    try {
      await window.Laporan.siapkan();
      const blob = window.Laporan.pdfBukuTabungan({ siswa: s, riwayat, level: hitungLevel(s.total_kg), cfg: CFG });
      window.Laporan.unduh(blob, `Buku-Tabungan-${s.nama.replace(/[^\w]+/g, "-")}.pdf`);
      toast("Buku tabungan diunduh");
    } catch (e) { toast("Gagal membuat PDF: " + e.message, true); }
  }
  function tampilError(e) {
    tampil(`<div class="card"><h2>Gagal memuat data</h2><p class="muted">${esc(e.message)}</p>
      <button class="btn btn-hijau" id="ulang" type="button">Coba lagi</button></div>`);
    $("#ulang").onclick = route;
  }
  // Kata bertanda minus (mis. "Al-Ghifari") tidak dipotong di tengah.
  const utuh = (s) => esc(s).replace(/(\S+-\S+)/g, '<span class="utuh">$1</span>');
  function kepala(eyebrow, judul, sub) {
    return `<header><div class="eyebrow">${esc(eyebrow)}</div><h1>${utuh(judul)}</h1>${sub ? `<div class="sub">${utuh(sub)}</div>` : ""}</header>`;
  }
  function ambilKilat() { const k = kilat; kilat = ""; return k ? `<div class="kilat" role="status">${esc(k)}</div>` : ""; }
  // ------------------------------------------------------------ lencana: ikon jenis sampah & inisial siswa
  const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IKON_SVG = (k) => `<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true">${IKON[k]}</svg>`;
  // Jenis bisa ditambah admin: kenali dari kata di namanya, sisanya pakai ikon daur ulang.
  const IKON_JENIS = [
    [/plastik|botol plastik|gelas plastik/i, "#2F6FB0", "#E3EEF9", '<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/>'],
    [/kardus|karton|dus/i, "#8A5A2B", "#F5E9DC", '<path d="M3 8l9-4 9 4v9l-9 4-9-4z"/><path d="M3 8l9 4 9-4M12 12v9"/>'],
    [/kertas|koran|buku|majalah/i, "#9A6A00", "#FFF1D6", '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>'],
    [/logam|kaleng|besi|alumin|tembaga/i, "#4E5D6C", "#E6EAEE", '<ellipse cx="12" cy="5" rx="6" ry="2"/><path d="M6 5v14c0 1.1 2.7 2 6 2s6-.9 6-2V5"/><path d="M6 12c0 1.1 2.7 2 6 2s6-.9 6-2"/>'],
    [/kaca|beling/i, "#1E7C7A", "#DDF2F1", '<path d="M10 2h4v4l1 2v12a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V8l1-2z"/><path d="M9 14h6"/>'],
    [/elektron|baterai|kabel/i, "#6B4FA8", "#ECE6F7", '<rect x="7" y="4" width="10" height="17" rx="2"/><path d="M10 2h4M12 9l-2 4h4l-2 4"/>']
  ];
  const IKON_DAUR = '<path d="M7 19H4l3-5M17 19h3l-3-5M9 7l3-5 3 5"/><path d="M7 14l-2.5-4M17 14l2.5-4M9 7h6M7 19h10"/>';
  const WARNA = [["#1F6B4A", "#E3F1E8"], ["#2F6FB0", "#E3EEF9"], ["#9A6A00", "#FFF1D6"], ["#8E3B6E", "#F7E4EF"], ["#1E7C7A", "#DDF2F1"], ["#6B4FA8", "#ECE6F7"], ["#B04A2F", "#FBE6DF"]];
  const hashWarna = (t) => WARNA[[...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % WARNA.length];
  function lencanaJenis(nama) {
    const k = IKON_JENIS.find(([re]) => re.test(nama || ""));
    const [w, l] = k ? [k[1], k[2]] : hashWarna(nama || "");
    return `<span class="lencana" style="--w:${w};--l:${l}">${SVG(k ? k[3] : IKON_DAUR)}</span>`;
  }
  function lencanaSiswa(nama) {
    // Lewati kata yang tidak diawali huruf, mis. "(Petugas)".
    const huruf = String(nama || "").trim().split(/\s+/).filter((x) => /^\p{L}/u.test(x)), kata = huruf.length ? huruf : ["?"], [w, l] = hashWarna(nama || "");
    const ini = (kata[0][0] + (kata.length > 1 ? kata[kata.length - 1][0] : "")).toUpperCase();
    return `<span class="lencana inisial" style="--w:${w};--l:${l}" aria-hidden="true">${esc(ini)}</span>`;
  }
  const LENCANA_TARIK = `<span class="lencana" style="--w:#B3261E;--l:#FDECEA">${SVG('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>')}</span>`;

  // ------------------------------------------------------------ riwayat per bulan (detail saldo & halaman siswa)
  function bagianRiwayat(riwayat) {
    return `<section class="list" aria-label="Riwayat"><div class="judul-riwayat"><h2>Riwayat</h2>
        ${riwayat.length ? `<div class="segmen kecil" role="group" aria-label="Saring riwayat">
          ${[["semua", "Semua"], ["setor", "Setoran"], ["tarik", "Penarikan"]].map(([k, l]) => `<button type="button" data-saring="${k}" aria-pressed="${k === "semua"}">${l}<small class="hitung">${riwayat.filter((r) => k === "semua" || r.tipe === k).length}</small></button>`).join("")}</div>` : ""}</div>
        <div id="isi-riwayat"></div></section>`;
  }
  // o: { bisaBatal, tampilPetugas, tambahan (data siswa untuk struk), baru (setoran yang ditandai), kosong }
  function pasangRiwayat(riwayat, o) {
    const idBaru = new Set((o.baru || []).map((r) => r.id));
    function gambar(saring) {
      const daftar = riwayat.filter((r) => saring === "semua" || r.tipe === saring), wadah = $("#isi-riwayat");
      if (!daftar.length) { wadah.innerHTML = `<div class="kosong">${riwayat.length ? "Tidak ada transaksi jenis ini." : esc(o.kosong || "Belum ada transaksi.")}</div>`; return; }
      const grup = new Map();
      daftar.forEach((r) => { const k = new Date(r.waktu).toLocaleDateString("id-ID", { month: "long", year: "numeric" }); if (!grup.has(k)) grup.set(k, []); grup.get(k).push(r); });
      wadah.innerHTML = [...grup].map(([bulan, rs]) => {
        const masuk = rs.filter((r) => r.tipe === "setor").reduce((a, r) => a + r.nilai, 0), keluar = rs.filter((r) => r.tipe === "tarik").reduce((a, r) => a + r.nilai, 0);
        return `<div class="bulan-kepala"><b>${esc(bulan)}</b><small>${masuk ? `<span class="plus">+${esc(rupiah(masuk))}</span>` : ""}${keluar ? `<span class="minus">−${esc(rupiah(keluar))}</span>` : ""}</small></div>`
          + rs.map((r) => barisTransaksi(r, false, o.bisaBatal, o.tampilPetugas)).join("");
      }).join("");
      if (o.bisaBatal) pasangBatal(wadah);
      pasangStruk(wadah, riwayat, o.tambahan);
      $$("[data-struk]", wadah).forEach((b) => { if (idBaru.has(b.dataset.struk)) b.closest(".row").classList.add("baru"); });
    }
    gambar("semua");
    $$("[data-saring]").forEach((b) => b.onclick = () => {
      $$("[data-saring]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); gambar(b.dataset.saring);
    });
  }
  // Grafik batang kecil; ketuk batang untuk melihat angkanya.
  function grafikMini(id, judul, data, fmt) {
    const maks = Math.max(...data.map((d) => d.nilai), 0.001);
    return `<div class="grafik-mini" id="${id}"><div class="gm-batang">${data.map((d, i) => `<button type="button" class="gm${d.sorot ? " sorot" : ""}" data-i="${i}" aria-pressed="false"
        aria-label="${esc(d.label + ": " + fmt(d.nilai))}" style="--h:${Math.max(0.04, d.nilai / maks).toFixed(3)}"><i></i><span>${esc(d.pendek)}</span></button>`).join("")}</div>
      <div class="gm-ket" aria-live="polite">${esc(judul)}</div></div>`;
  }
  function pasangGrafikMini(id, judul, data, fmt) {
    const g = $("#" + id);
    if (!g) return;
    $$(".gm", g).forEach((b) => b.onclick = () => {
      const nyala = b.getAttribute("aria-pressed") !== "true", d = data[b.dataset.i];
      $$(".gm", g).forEach((x) => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", String(nyala));
      $(".gm-ket", g).textContent = nyala ? `${d.label}: ${fmt(d.nilai)}${d.ket ? " · " + d.ket : ""}` : judul;
    });
  }
  const awalHari = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  function sejak(w) {
    const h = Math.round((awalHari(new Date()) - awalHari(new Date(w))) / 864e5);
    return h <= 0 ? "hari ini" : h === 1 ? "kemarin" : h + " hari lalu";
  }

  // tampilPetugas: tampilkan nama akun yang mencatat (layar admin/petugas).
  function barisTransaksi(r, tampilNama, bisaBatal, tampilPetugas) {
    const oleh = tampilPetugas && r.petugas ? `<span class="oleh"> · oleh ${esc(r.petugas)}</span>` : "";
    const tombol = (tipe, ket, label) => `<button type="button" class="btn-batal" data-batal="${esc(String(r.id).replace(/^[st]/, ""))}" data-tipe="${tipe}"
        data-ket="${esc(ket)}" data-nilai="${Number(r.nilai) || 0}" aria-label="${esc(label)}" title="${tipe === "tarik" ? "Batalkan penarikan" : "Batalkan setoran"}">${IKON_BATAL}</button>`;
    if (r.tipe === "tarik") {
      const judul = tampilNama ? esc(r.nama) : "Penarikan saldo";
      const ket = (tampilNama ? `Kelas ${esc(r.kelas)} · ` : "") + esc(tgl(r.waktu)) + (r.keterangan ? " · " + esc(r.keterangan) : "") + oleh;
      const batal = bisaBatal ? tombol("tarik", `${rupiah(r.nilai)}${r.nama ? " milik " + r.nama : ""}`, `Batalkan penarikan ${rupiah(r.nilai)}`) : "";
      return `<div class="row">${tampilNama ? lencanaSiswa(r.nama) : LENCANA_TARIK}<div class="kiri"><div class="nama">${judul}</div><div class="ket">${ket}</div></div>
        <div class="kanan minus${batal ? " dengan-aksi" : ""}"><span>− ${esc(rupiah(r.nilai))}</span>${batal}</div></div>`;
    }
    const judul = tampilNama ? esc(r.nama) : esc(r.jenis);
    const ket = (tampilNama ? `Kelas ${esc(r.kelas)} · ${esc(r.jenis)}` : `${esc(tgl(r.waktu))} · +${esc(rupiah(r.nilai))}`) + oleh;
    const batal = bisaBatal ? tombol("setor", `${r.jenis} ${kg(r.berat_kg)} (${rupiah(r.nilai)})${r.nama ? " milik " + r.nama : ""}`,
      `Batalkan setoran ${r.jenis} ${kg(r.berat_kg)}`) : "";
    // Ketuk setoran untuk melihat struknya (dipasang oleh pasangStruk).
    return `<div class="row">${tampilNama ? lencanaSiswa(r.nama) : lencanaJenis(r.jenis)}<button type="button" class="kiri" data-struk="${esc(r.id)}" aria-label="Lihat struk setoran ${esc(r.jenis + " " + kg(r.berat_kg) + ", " + tgl(r.waktu))}">
      <span class="nama">${judul}</span><span class="ket">${ket}</span></button>
      <div class="kanan${batal ? " dengan-aksi" : ""}"><span>${esc(kg(r.berat_kg))}</span>${batal}</div></div>`;
  }
  // Tombol batalkan setoran/penarikan (khusus admin). Minta konfirmasi dulu.
  function pasangBatal(akar) {
    $$("[data-batal]", akar).forEach((b) => b.onclick = () => {
      $$(".konfirmasi.batal-setor", akar).forEach((x) => x.remove());
      const tarik = b.dataset.tipe === "tarik";
      const row = b.closest(".row"), k = document.createElement("div");
      k.className = "konfirmasi bahaya batal-setor"; k.setAttribute("role", "alertdialog");
      k.innerHTML = `<b>Batalkan ${tarik ? "penarikan" : "setoran"} ${esc(b.dataset.ket)}?</b>
        <div class="small">${tarik
          ? `Penarikan dihapus dan saldo siswa bertambah kembali ${esc(rupiah(b.dataset.nilai))}. Pakai ini hanya untuk penarikan yang salah input; kalau uangnya sudah diserahkan, minta dikembalikan dulu.`
          : `Setoran dihapus dan saldo siswa berkurang ${esc(rupiah(b.dataset.nilai))}. Pakai ini hanya untuk setoran yang salah input.`}</div>
        <div class="grid2"><button type="button" class="btn btn-garis" data-k="tidak">Tidak</button>
          <button type="button" class="btn btn-bahaya" data-k="ya">Ya, batalkan</button></div>`;
      row.after(k);
      k.querySelector('[data-k="tidak"]').focus();
      k.querySelector('[data-k="tidak"]').onclick = () => k.remove();
      k.querySelector('[data-k="ya"]').onclick = async (e) => {
        sibuk(e.target, true, "Membatalkan…"); k.querySelector('[data-k="tidak"]').disabled = true;
        try {
          if (tarik) await api.batalTarik(Number(b.dataset.batal)); else await api.batalSetor(Number(b.dataset.batal));
          kilat = `${tarik ? "Penarikan" : "Setoran"} ${b.dataset.ket} dibatalkan.`;
          route();
        } catch (x) { toast(x.message, true); k.remove(); }
      };
    });
  }
  // ------------------------------------------------------------ struk setoran
  // r: baris setoran (+ nama/kelas/nis siswa); r.saldo hanya ada tepat setelah menyetor.
  function isiStruk(r) {
    const b = [["No. setoran", "S-" + String(r.id).replace(/^s/, "")], ["Waktu", tglJam(r.waktu)], ["Nama", r.nama],
      ["Kelas", r.kelas + (r.nis ? " · NIS " + r.nis : "")], ["Jenis sampah", r.jenis], ["Berat", kg(r.berat_kg)]];
    if (isFinite(r.harga_per_kg)) b.push(["Harga", rupiah(r.harga_per_kg) + "/kg"]);
    b.push(["Nilai setoran", rupiah(r.nilai)]);
    if (r.saldo != null) b.push(["Saldo sekarang", rupiah(r.saldo)]);
    if (r.petugas) b.push(["Dicatat oleh", r.petugas]);
    return b;
  }
  function bukaStruk(r) {
    const baris = isiStruk(r);
    const teks = `*Struk Setoran Bank Sampah*\n${CFG.NAMA_SEKOLAH || ""}\n\n` + baris.map(([k, v]) => `${k}: ${v}`).join("\n") + "\n\nTerima kasih sudah menabung sampah!";
    const d = document.createElement("dialog");
    d.className = "struk-dialog"; d.setAttribute("aria-labelledby", "struk-judul");
    d.innerHTML = `<div class="struk">
        <div class="struk-kepala"><img src="icons/logo-sekolah.png" alt="" width="44" height="44">
          <div><b>Bank Sampah</b><small>${esc(CFG.NAMA_SEKOLAH || "")}</small></div></div>
        <h2 id="struk-judul">Struk Setoran</h2>
        <dl>${baris.map(([k, v]) => `<div${k === "Nilai setoran" ? ' class="utama"' : ""}><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <p class="small">Terima kasih sudah menabung sampah!</p></div>
      <div class="struk-aksi">
        <div class="grid2"><a class="btn btn-hijau" href="https://wa.me/?text=${encodeURIComponent(teks)}" target="_blank" rel="noopener">WhatsApp</a>
          <button type="button" class="btn btn-garis" data-k="cetak">Cetak</button></div>
        <button type="button" class="btn-teks" data-k="tutup">Tutup</button></div>`;
    document.body.appendChild(d);
    const tutup = () => { if (d.open) d.close(); };
    const selesaiCetak = () => document.body.classList.remove("cetak-struk");
    d.addEventListener("close", () => { selesaiCetak(); window.removeEventListener("hashchange", tutup); d.remove(); });
    window.addEventListener("hashchange", tutup);
    d.addEventListener("click", (e) => { if (e.target === d) tutup(); });   // ketuk di luar kotak
    d.querySelector('[data-k="tutup"]').onclick = tutup;
    d.querySelector('[data-k="cetak"]').onclick = () => {
      document.body.classList.add("cetak-struk");
      window.addEventListener("afterprint", selesaiCetak, { once: true });
      window.print();
    };
    d.showModal();
  }
  // tambahan: data siswa untuk riwayat yang barisnya tidak memuat nama/kelas.
  function pasangStruk(akar, daftar, tambahan) {
    $$("[data-struk]", akar).forEach((b) => b.onclick = () => {
      const r = daftar.find((x) => x.id === b.dataset.struk);
      if (r) bukaStruk({ ...r, ...(tambahan || {}) });
    });
  }
  const awalBulan = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const awalBulanBerikut = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1);
  function sibuk(tombol, ya, teks) {
    if (!tombol) return;
    // Simpan isi asli (termasuk ikon) supaya tombol kembali utuh setelah selesai.
    if (ya) { if (!tombol.disabled) tombol.dataset.isi = tombol.innerHTML; tombol.textContent = teks || "Menyimpan…"; tombol.disabled = true; }
    else { if (tombol.dataset.isi != null) tombol.innerHTML = tombol.dataset.isi; delete tombol.dataset.isi; tombol.disabled = false; }
  }
  function sessionGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* abaikan */ } }
  function pindah(h) { if (location.hash === h) route(); else location.hash = h; }
  const cocokSiswa = (s, q) => (s.nama + " " + s.kelas + " " + (s.nis || "")).toLowerCase().includes(q);

  // ------------------------------------------------------------ menu
  const IKON = {
    beranda: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    setor: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    tarik: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M12 15V3M8 7l4-4 4 4"/>',
    saldo: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
    rekap: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    kelola: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 7 0 0 1 14 0v1"/><path d="M16 3.5a4 4 0 0 1 0 9M22 21v-1a7 7 0 0 0-4-6.3"/>',
    peringkat: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
    kartu: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M14 9h4v4h-4zM6 9h5M6 12h5M6 15h3"/>',
    naik: '<path d="M12 19V5M5 12l7-7 7 7"/><path d="M5 21h14"/>',
    cadangan: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'
  };
  function menuUntuk(peran) {
    return peran === "admin"
      ? [["beranda", "Beranda"], ["setor", "Setor"], ["tarik", "Tarik"], ["saldo", "Saldo"], ["rekap", "Rekap"], ["kelola", "Kelola"]]
      : [["beranda", "Beranda"], ["setor", "Setor"], ["saldo", "Saldo"], ["rekap", "Rekap"], ["kelola", "Akun"]];
  }
  function gambarNav(hal) {
    const nav = $("#nav"), m = menuUntuk(pengguna.peran);
    const aktif = ["pengguna", "naik-kelas", "cadangan"].includes(hal) ? "kelola" : ["peringkat", "kartu"].includes(hal) ? "beranda" : hal;
    nav.style.setProperty("--kolom-nav", String(m.length));
    // Merek & akun hanya tampil di layar lebar (menu samping); di HP disembunyikan CSS.
    nav.innerHTML = `<div class="nav-merek"><img src="icons/logo-sekolah.png" alt="" width="40" height="40">
        <span><b>Bank Sampah</b><small>${utuh(CFG.NAMA_SEKOLAH || "")}</small></span></div>`
      + m.map(([k, l]) => `<a href="#/${k}"${k === aktif ? ' aria-current="page"' : ""}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${IKON[k]}</svg>${l}</a>`).join("")
      + `<div class="nav-akun">${lencanaSiswa(pengguna.nama)}<span><b>${esc(pengguna.nama)}</b><small>${esc(NAMA_PERAN[pengguna.peran] || "")}</small></span>
        <button type="button" class="nav-keluar" title="Keluar dari akun">${IKON_KELUAR}<span>Keluar</span></button></div>`;
    $(".nav-keluar", nav).onclick = keluar;
    nav.hidden = false;
    document.body.classList.add("ada-nav");
  }

  // ------------------------------------------------------------ routing
  // Saat sinyal lambat dan pengguna cepat berpindah menu, halaman lama yang
  // selesai belakangan bisa menimpa halaman baru. Kalau itu terjadi, muat ulang
  // halaman yang sedang dibuka.
  let nomorRute = 0, ruteSelesai = 0;
  async function route() {
    const n = ++nomorRute;
    try { await jalankanRute(); }
    finally {
      if (n === nomorRute) ruteSelesai = n;
      else if (ruteSelesai > n) route();
    }
  }
  async function jalankanRute() {
    const hash = location.hash.replace(/^#\/?/, "") || "beranda";
    const [hal, param] = hash.split("/");
    // Kelas tata letak diatur di satu tempat supaya tidak "bocor" antarhalaman.
    document.body.classList.remove("hal-masuk", "ada-nav");
    const masukPenuh = !!(pengguna && pengguna.peran);
    $("#keluar-atas").hidden = !masukPenuh; document.body.classList.toggle("ada-keluar", masukPenuh);
    view.dataset.hal = !pengguna || !pengguna.peran ? "masuk"
      : pengguna.peran === "siswa" ? (hal === "peringkat" ? "peringkat" : "siswa") : (hal || "beranda");
    if (param) view.dataset.sub = "1"; else delete view.dataset.sub;
    if (!pengguna) return halamanMasuk();
    if (!pengguna.peran) return halamanBelumTerdaftar();
    view.innerHTML = KERANGKA;
    try {
      if (pengguna.peran === "siswa") { $("#nav").hidden = true; return hal === "peringkat" ? await halamanPeringkat() : await halamanSiswa(); }
      gambarNav(hal || "beranda");
      const admin = pengguna.peran === "admin";
      const id = param ? decodeURIComponent(param) : "";
      if (hal === "setor") await halamanSetor(id);
      else if (hal === "tarik" && admin) await halamanTarik(id);
      else if (hal === "saldo" && id) await halamanDetailSaldo(id);
      else if (hal === "saldo") await halamanSaldo();
      else if (hal === "rekap") await halamanRekap();
      else if (hal === "pengguna" && admin) {
        if (id === "baru") halamanFormPengguna(null);
        else if (id === "impor") halamanImpor();
        else if (id) await halamanUbahPengguna(id);
        else await halamanPengguna();
      }
      else if (hal === "peringkat") await halamanPeringkat();
      else if (hal === "kartu") await halamanKartu();
      else if (hal === "naik-kelas" && admin) await halamanNaikKelas();
      else if (hal === "cadangan" && admin) await halamanCadangan();
      else if (hal === "kelola") await halamanKelola();
      else { view.dataset.hal = "beranda"; delete view.dataset.sub; await halamanBeranda(); }
    } catch (e) { tampilError(e); }
  }

  // ------------------------------------------------------------ login (satu jalur)
  const IKON_MATA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function halamanMasuk() {
    $("#nav").hidden = true;
    document.body.classList.add("hal-masuk");
    tampil(`<section class="sambut">
        <div class="sambut-daun" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <img src="icons/logo-sekolah.png" alt="Logo SMA Muhammadiyah Al-Ghifari" class="logo" width="84" height="84">
        <div class="sambut-program">${esc(CFG.NAMA_PROGRAM || "Tabungan Hijau")}</div>
        <h1>Bank Sampah<br>${utuh(CFG.NAMA_SEKOLAH || "")}</h1>
        <p>Pilah sampahmu, tabung nilainya.</p>
        <ul class="sambut-fitur">
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 7h18M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/></svg>Timbang &amp; setor</li>
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/></svg>Saldo tabungan</li>
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>Peringkat &amp; level</li>
        </ul>
      </section>
      <form class="card kartu-masuk" id="form-masuk" novalidate>
        <h2>Masuk</h2>
        <div class="field"><label for="id-masuk">NIS atau email</label>
          <div class="input-ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
          <input class="input" id="id-masuk" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Contoh: 240001 atau nama@sekolah.id"></div></div>
        <div class="deteksi" id="deteksi" aria-live="polite"></div>
        <div class="field"><label for="sandi">Kata sandi</label>
          <div class="sandi-wrap input-ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><input class="input" id="sandi" type="password" autocomplete="current-password">
            <button type="button" class="intip" id="intip" aria-label="Tampilkan kata sandi" aria-pressed="false">${IKON_MATA}</button></div>
          <div class="capslock" id="capslock" role="status" hidden>Caps Lock menyala</div></div>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-hijau btn-masuk" type="submit">Masuk <svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
        <p class="small muted" style="margin:0">Siswa memakai NIS, admin dan petugas memakai email. Sistem mengenali jenis akun secara otomatis.</p>
      </form>
      ${api.mode === "demo" ? `<section class="card small"><b>Coba akun demo</b><span class="muted">Ketuk untuk mengisi otomatis.</span>
        <div class="chips">${[["Siswa", "240001", "240001"], ["Admin", "admin@demo.id", "admin123"], ["Petugas", "petugas@demo.id", "petugas123"]]
          .map(([l, i, p]) => `<button type="button" class="chip" data-demo-id="${i}" data-demo-sandi="${p}">${l}</button>`).join("")}</div></section>`
        : `<p class="small muted" style="text-align:center">Lupa kata sandi? Hubungi admin bank sampah.</p>`}`);
    const idEl = $("#id-masuk"), det = $("#deteksi");
    function deteksi() {
      const v = idEl.value.trim();
      let html = "", kelas = "";
      if (v.includes("@")) { kelas = "staf"; html = `<span class="tanda" aria-hidden="true"></span><span>Masuk sebagai <b>Admin / Petugas</b></span>`; }
      else if (/^[A-Za-z0-9._-]+$/.test(v)) { kelas = "siswa"; html = `<span class="tanda" aria-hidden="true"></span><span>Masuk sebagai <b>Siswa</b> dengan NIS</span>`; }
      else if (v) { kelas = "ragu"; html = "Periksa kembali NIS atau email."; }
      det.className = "deteksi " + kelas; det.innerHTML = html;
      $("#err").textContent = "";
    }
    idEl.oninput = deteksi;
    $("#sandi").oninput = () => { $("#err").textContent = ""; };
    const cekCaps = (e) => { if (e.getModifierState) $("#capslock").hidden = !e.getModifierState("CapsLock"); };
    $("#sandi").addEventListener("keydown", cekCaps); $("#sandi").addEventListener("keyup", cekCaps);
    $("#sandi").addEventListener("blur", () => { $("#capslock").hidden = true; });
    $("#intip").onclick = (e) => {
      const b = e.currentTarget, lihat = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(lihat)); b.setAttribute("aria-label", lihat ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
      $("#sandi").type = lihat ? "text" : "password";
    };
    $$("[data-demo-id]").forEach((b) => b.onclick = () => { idEl.value = b.dataset.demoId; $("#sandi").value = b.dataset.demoSandi; deteksi(); $("#form-masuk button[type=submit]").focus(); });
    $("#form-masuk").onsubmit = async (ev) => {
      ev.preventDefault();
      const idm = idEl.value.trim(), sandi = $("#sandi").value, err = $("#err");
      err.textContent = "";
      if (!idm || !sandi) { err.textContent = "NIS/email dan kata sandi wajib diisi."; return (idm ? $("#sandi") : idEl).focus(); }
      const tombol = ev.target.querySelector('button[type="submit"]');
      sibuk(tombol, true, "Masuk…");
      try {
        pengguna = await api.masuk(idm, sandi);
        toast(`${sapaan()}, ${pengguna.nama}!`);
        pindah("#/beranda");
      } catch (e) {
        err.textContent = e.message; sibuk(tombol, false);
        const f = $("#form-masuk"); f.classList.remove("goyang"); void f.offsetWidth; f.classList.add("goyang");
      }
    };
  }
  function halamanBelumTerdaftar() {
    $("#nav").hidden = true;
    document.body.classList.add("hal-masuk");
    tampil(`<div class="login-wrap">${kepala("Akun belum aktif", "Belum terdaftar",
      "Akun " + pengguna.email + " bisa login, tapi belum didaftarkan di aplikasi. Hubungi admin bank sampah.")}
      <button class="btn btn-keluar" id="keluar" type="button">${IKON_KELUAR} Keluar</button></div>`);
    $("#keluar").onclick = keluar;
  }
  async function keluar() {
    try { await api.keluar(); } catch (e) { /* sesi lokal tetap dihapus */ }
    pengguna = null;
    try { sessionStorage.clear(); } catch (e) { /* abaikan */ }
    pindah("#/beranda");
  }

  function formSandi() {
    return `<details class="card lipat"><summary><span class="lencana" style="--w:#1F6B4A;--l:#E3F1E8"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
      <span><b>Ganti kata sandi</b><small>Ketuk untuk membuka</small></span></summary>
      <form id="form-sandi" novalidate>
      <div class="field"><label for="sandi-baru">Kata sandi baru</label>
        <input class="input" id="sandi-baru" type="password" autocomplete="new-password"></div>
      <div class="field"><label for="sandi-ulang">Ulangi kata sandi baru</label>
        <input class="input" id="sandi-ulang" type="password" autocomplete="new-password"></div>
      <div class="pesan-error" id="err-sandi" role="alert"></div>
      <button class="btn btn-garis" type="submit">Simpan Kata Sandi</button></form></details>`;
  }
  function pasangFormSandi() {
    $("#form-sandi").onsubmit = async (ev) => {
      ev.preventDefault();
      const a = $("#sandi-baru").value, b = $("#sandi-ulang").value, err = $("#err-sandi");
      err.textContent = "";
      if (a.length < 6) { err.textContent = "Kata sandi minimal 6 karakter."; return; }
      if (a !== b) { err.textContent = "Kedua kata sandi tidak sama."; return; }
      const tombol = ev.target.querySelector("button"); sibuk(tombol, true);
      try { await api.gantiSandi(a); toast("Kata sandi diganti"); ev.target.reset(); }
      catch (e) { err.textContent = e.message; }
      finally { sibuk(tombol, false); }
    };
  }

  // ------------------------------------------------------------ siswa
  function kartuLevel(totalKg) {
    const lv = hitungLevel(totalKg);
    return `<section class="card level" aria-label="Level penabung">
      <div class="level-atas"><div><div class="small muted">Level penabung</div><div class="level-nama">${esc(lv.nama)}</div></div>
        <span class="level-ke">Level ${lv.ke}/${LEVEL.length}</span></div>
      <div class="bar besar"><i style="width:${Math.max(4, Math.round(lv.progres * 100))}%"></i></div>
      <div class="small muted">${lv.berikut ? `${esc(kg(lv.kurang))} lagi menuju <b>${esc(lv.berikut)}</b>` : "Level tertinggi! Terima kasih sudah ikut menjaga bumi."}</div>
      <div class="tangga" role="group" aria-label="Tingkatan level">${LEVEL.map((l, i) => `<button type="button" class="anak-tangga${i <= lv.indeks ? " capai" : ""}${i === lv.indeks ? " kini" : ""}" data-lv="${i}" aria-label="${esc(l.nama)}, mulai ${l.min} kg">
        <svg viewBox="0 0 24 24" aria-hidden="true">${l.ikon}</svg><span>${esc(l.nama)}</span></button>`).join("")}</div>
      <div class="small info-lv" id="info-lv" aria-live="polite"></div></section>`;
  }
  function pasangLevel(totalKg) {
    $$("[data-lv]").forEach((b) => b.onclick = () => {
      const l = LEVEL[Number(b.dataset.lv)];
      $$("[data-lv]").forEach((x) => x.classList.toggle("dipilih", x === b));
      $("#info-lv").textContent = totalKg >= l.min ? `${l.nama}: sudah tercapai (mulai ${l.min} kg).` : `${l.nama}: mulai ${l.min} kg, kurang ${kg(l.min - totalKg)} lagi.`;
    });
  }

  async function halamanSiswa() {
    const [s, riwayat] = await Promise.all([api.saldoSatu(pengguna.siswa_id), api.riwayat(pengguna.siswa_id)]);
    if (!s) throw new Error("Data siswa tidak ditemukan. Hubungi admin bank sampah.");
    // Setoran baru sejak siswa terakhir membuka aplikasi (dicatat per akun di perangkat ini).
    const kunciLihat = "bank-sampah-lihat-" + pengguna.id, setoranSaya = riwayat.filter((r) => r.tipe === "setor");
    let lihat = null; try { lihat = localStorage.getItem(kunciLihat); } catch (e) { /* abaikan */ }
    const baru = lihat ? setoranSaya.filter((r) => new Date(r.waktu) > new Date(lihat)) : [];
    if (setoranSaya.length) try { localStorage.setItem(kunciLihat, setoranSaya[0].waktu); } catch (e) { /* abaikan */ }
    const now = new Date();
    const bulanan = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const rs = setoranSaya.filter((r) => { const w = new Date(r.waktu); return w.getFullYear() === d.getFullYear() && w.getMonth() === d.getMonth(); });
      return { label: d.toLocaleDateString("id-ID", { month: "long", year: "numeric" }), pendek: d.toLocaleDateString("id-ID", { month: "short" }),
        nilai: Math.round(rs.reduce((a, r) => a + r.berat_kg, 0) * 10) / 10, ket: rs.length ? `${rs.length} setoran · +${rupiah(rs.reduce((a, r) => a + r.nilai, 0))}` : "belum ada setoran", sorot: i === 5 };
    });
    const JUDUL_GRAFIK = "Ketuk batang untuk melihat rinciannya";
    tampil(`${kepala(sapaan(), s.nama, "Kelas " + s.kelas + " · NIS " + s.nis)}
      ${baru.length ? `<div class="kilat" role="status"><b>${baru.length} setoran baru</b> sejak terakhir kamu membuka: +${esc(rupiah(baru.reduce((a, r) => a + r.nilai, 0)))}. Ketuk setoran di Riwayat untuk melihat struknya.</div>` : ""}
      <div class="susun">
      <section class="hero" aria-label="Saldo">
        <div><div class="label">Saldo tabunganmu</div><div class="big">${angkaAnim(s.saldo, "rp")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(s.total_kg, "kg")}</b><span>Sampah disetor</span></div>
          <div class="stat"><b>${angkaAnim(s.total_tarik, "rp")}</b><span>Sudah ditarik</span></div>
        </div>
        ${setoranSaya.length ? `<div class="label terakhir">Setoran terakhir ${esc(sejak(setoranSaya[0].waktu))} · ${esc(setoranSaya[0].jenis)} ${esc(kg(setoranSaya[0].berat_kg))}</div>` : ""}
      </section>
      ${setoranSaya.length ? `<section class="card"><h2>Sampahmu 6 bulan terakhir</h2>${grafikMini("grafik-siswa", JUDUL_GRAFIK, bulanan, kg)}</section>` : ""}
      ${kartuLevel(s.total_kg)}
      ${kartuDampak(riwayat.filter((r) => r.tipe === "setor"), "Dampakmu bagi bumi")}
      <div class="pintasan">
        <a href="#/peringkat"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.peringkat}</svg><span><b>Peringkat</b><small>Siapa paling rajin?</small></span></a>
        <button type="button" id="kartu-saya" aria-expanded="false" aria-controls="qr-saya"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.kartu}</svg><span><b>Kartu saya</b><small>QR untuk menyetor</small></span></button>
      </div>
      <section class="card qr-saya" id="qr-saya" hidden aria-label="Kartu QR saya"></section>
      <button class="btn btn-garis" id="unduh-buku" type="button">${IKON_UNDUH} Unduh Buku Tabungan (PDF)</button>
      </div>
      <div class="susun">
      ${bagianRiwayat(riwayat)}
      <p class="small muted" style="margin:0">Setor sampah dan penarikan saldo dilakukan lewat petugas bank sampah di sekolah.</p>
      ${formSandi()}
      </div>`);
    pasangLevel(s.total_kg);
    pasangRiwayat(riwayat, { tambahan: { nama: s.nama, kelas: s.kelas, nis: s.nis }, baru, kosong: "Belum ada setoran. Ayo mulai menabung sampah!" });
    pasangGrafikMini("grafik-siswa", JUDUL_GRAFIK, bulanan, kg);
    pasangFormSandi();
    $("#kartu-saya").onclick = async (e) => {
      const b = e.currentTarget, kotak = $("#qr-saya"), buka = kotak.hidden;
      if (buka && !kotak.innerHTML) {
        try {
          await siapQr();
          kotak.innerHTML = s.nis ? `<div class="qr-besar">${window.Laporan.svgQr(s.nis, "Kode QR kartu " + s.nama)}</div>
            <div class="qr-teks"><b>${esc(s.nama)}</b><span>Kelas ${esc(s.kelas)} · NIS ${esc(s.nis)}</span>
            <small>Tunjukkan QR ini ke petugas saat menyetor. Petugas memindainya dari menu Setor.</small></div>`
            : `<div class="kosong">Akunmu belum punya NIS. Hubungi admin bank sampah.</div>`;
        } catch (x) { toast(x.message, true); return; }
      }
      kotak.hidden = !buka; b.setAttribute("aria-expanded", String(buka));
      if (buka) kotak.scrollIntoView({ behavior: kurangGerak() ? "auto" : "smooth", block: "nearest" });
    };
    $("#unduh-buku").onclick = () => unduhBuku(s, riwayat);
  }

  // ------------------------------------------------------------ dampak lingkungan
  function kartuDampak(daftarSetor, judul) {
    const d = window.Laporan.dampak(daftarSetor);
    if (!(d.kg > 0)) return "";
    const isi = [[`${fmtAngka(d.co2, d.co2 < 10 ? 1 : 0)} kg`, "emisi CO₂ dicegah", '<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>']];
    if (d.botol >= 1) isi.push([fmtAngka(d.botol), "botol plastik didaur ulang", '<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/>']);
    if (d.pohon >= 0.05) isi.push([fmtAngka(d.pohon, 1), "pohon terselamatkan", '<path d="M12 22v-6"/><path d="M12 2l6 8h-3l4 6H5l4-6H6z"/>']);
    return `<section class="card" aria-label="${esc(judul)}"><h2>${esc(judul)}</h2>
      <div class="dampak-grid">${isi.map(([a, b, ikon]) => `<div>${SVG(ikon)}<b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("")}</div>
      <p class="small muted" style="margin:0">Angka perkiraan dari jenis dan berat sampah yang disetor.</p></section>`;
  }

  // ------------------------------------------------------------ papan peringkat
  const PERIODE_PERINGKAT = { bulan: "Bulan ini", tahun: "Tahun ini", semua: "Semua waktu" };
  async function halamanPeringkat() {
    const now = new Date(), siswa = pengguna.peran === "siswa";
    let periode = sessionGet("periodePeringkat") || "bulan";
    if (!PERIODE_PERINGKAT[periode]) periode = "bulan";
    const dari = periode === "bulan" ? awalBulan(now) : periode === "tahun" ? new Date(now.getFullYear(), 0, 1) : new Date(2000, 0, 1);
    const sampai = periode === "bulan" ? awalBulanBerikut(now) : periode === "tahun" ? new Date(now.getFullYear() + 1, 0, 1) : new Date(now.getTime() + 864e5);
    const p = await api.peringkat(dari, sampai);
    const label = periode === "bulan" ? now.toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : periode === "tahun" ? "Tahun " + now.getFullYear() : "Sejak awal";
    const maksKelas = p.kelas.length ? p.kelas[0].kg : 1, maksSiswa = p.siswa.length ? p.siswa[0].kg : 1;
    // Baris sendiri ditandai database (saya). Database lama tanpa tanda itu: kenali dari nama + peringkat.
    const milikku = (x) => siswa && p.saya && (typeof x.saya === "boolean" ? x.saya : x.peringkat === p.saya.peringkat && x.nama === pengguna.nama);
    const atas = p.saya ? p.siswa.filter((x) => x.kg > p.saya.kg).pop() : null;
    const ajakan = !p.saya ? "" : p.saya.peringkat === 1 ? "Kamu di puncak! Pertahankan, ya."
      : atas ? `Setor ${kg(Math.round((atas.kg - p.saya.kg) * 100) / 100)} lagi untuk menyamai peringkat #${atas.peringkat}.` : "";
    const podium = p.siswa.length >= 3 ? p.siswa.slice(0, 3) : [];
    const sisa = podium.length ? p.siswa.slice(3) : p.siswa;
    const kolomPodium = (x, i) => `<div class="podium-kolom k${i + 1}${milikku(x) ? " saya" : ""}">
        ${i === 0 ? `<svg class="mahkota" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/></svg>` : ""}
        ${lencanaSiswa(x.nama)}<b>${esc(x.nama)}</b><small>Kelas ${esc(x.kelas)}</small>
        <div class="podium-alas"><span>${x.peringkat}</span><em>${esc(kg(x.kg))}</em></div></div>`;
    tampil(`${siswa ? `<a href="#/beranda" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Kembali</a>` : ""}
      ${kepala("Papan peringkat", "Pahlawan sampah", label + " · berdasarkan berat sampah")}
      <div class="segmen" role="group" aria-label="Periode">
        ${Object.keys(PERIODE_PERINGKAT).map((k) => `<button type="button" data-periode="${k}" aria-pressed="${k === periode}">${PERIODE_PERINGKAT[k]}</button>`).join("")}
      </div>
      ${siswa ? `<section class="hero peringkat-saya" aria-label="Peringkatmu">${p.saya
        ? `<div><div class="label">Peringkatmu</div><div class="big">#${p.saya.peringkat}</div></div>
           <div class="label">dari ${p.peserta} penabung · ${esc(kg(p.saya.kg))} sampah</div>
           ${ajakan ? `<div class="ajakan">${esc(ajakan)}</div>` : ""}`
        : `<div><div class="label">Peringkatmu</div><div class="big">–</div></div><div class="label">Belum ada setoran pada periode ini. Ayo setor sampah!</div>`}</section>` : ""}
      ${p.siswa.length ? `
      <section class="list" aria-label="Siswa teratas"><h2>Siswa teratas</h2>
        ${podium.length ? `<div class="podium" role="list">${[1, 0, 2].map((i) => `<div role="listitem" aria-label="Peringkat ${podium[i].peringkat}: ${esc(podium[i].nama)}, ${esc(kg(podium[i].kg))}">${kolomPodium(podium[i], i)}</div>`).join("")}</div>` : ""}
        ${sisa.map((x) => `<div class="row peringkat-baris${milikku(x) ? " saya" : ""}"><span class="medali${x.peringkat <= 3 ? " m" + x.peringkat : ""}" aria-label="Peringkat ${x.peringkat}">${x.peringkat}</span>
          ${lencanaSiswa(x.nama)}<div class="kiri"><div class="nama">${esc(x.nama)}${milikku(x) ? ' <span class="kamu">Kamu</span>' : ""}</div><div class="ket">Kelas ${esc(x.kelas)}</div>
          <span class="mini-bar" aria-hidden="true"><i style="width:${Math.max(3, Math.round(x.kg / maksSiswa * 100))}%"></i></span></div>
          <div class="kanan">${esc(kg(x.kg))}</div></div>`).join("")}
      </section>
      <section class="card"><h2>Kelas teratas</h2>
        ${p.kelas.map((k, i) => `<div class="bar-item"><div class="atas"><b><span class="no-urut n${i + 1}">${i + 1}</span>Kelas ${esc(k.kelas)}</b><span class="muted">${esc(kg(k.kg))} · ${k.siswa} siswa</span></div>
          <div class="bar"><i style="width:${Math.max(3, Math.round(k.kg / maksKelas * 100))}%${i === 0 ? ";background:var(--kuning)" : ""}"></i></div></div>`).join("")}
      </section>` : `<div class="kosong">Belum ada setoran pada periode ini.</div>`}`);
    $$("[data-periode]").forEach((b) => b.onclick = () => { sessionSet("periodePeringkat", b.dataset.periode); route(); });
  }

  // ------------------------------------------------------------ kartu QR
  async function unduhKartu(daftar, namaBerkas, judul) {
    await Promise.all([siapQr(), window.Laporan.siapkan()]);
    window.Laporan.unduh(window.Laporan.pdfKartu(daftar, CFG, judul), namaBerkas);
  }
  const namaFile = (s) => String(s).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  async function halamanKartu() {
    const daftar = (await api.saldo()).filter((s) => s.nis);
    const kelas = Array.from(new Set(daftar.map((s) => s.kelas))).sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
    let pilihan = sessionGet("kelasKartu") || "", ke = 0;
    if (!kelas.includes(pilihan)) pilihan = "";
    const isiKelas = () => daftar.filter((s) => !pilihan || s.kelas === pilihan).sort((a, b) => a.kelas.localeCompare(b.kelas, "id", { numeric: true }) || a.nama.localeCompare(b.nama, "id"));
    const IKON_LANGKAH = ['<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/>', IKON_KAMERA.replace(/^<svg[^>]*>|<\/svg>$/g, ""), '<path d="M20 6L9 17l-5-5"/>'];
    tampil(`${kepala("Kartu siswa", "Kartu QR bank sampah", "Petugas cukup memindai kartu, tanpa mengetik nama.")}
      ${daftar.length ? `<section class="card"><h2>Cetak kartu</h2>
        ${kelas.length > 1 ? `<div class="saring" role="group" aria-label="Pilih kelas">
          ${["", ...kelas].map((k) => `<button type="button" class="chip" data-kelas-kartu="${esc(k)}" aria-pressed="${k === pilihan}">${k ? "Kelas " + esc(k) : "Semua kelas"}</button>`).join("")}</div>` : ""}
        <div class="pratinjau-kartu" id="pratinjau-kartu" aria-live="polite"></div>
        <p class="small muted" id="info-kartu" style="margin:0"></p>
        <button class="btn btn-hijau" id="unduh-kartu" type="button">${IKON_UNDUH} <span>Unduh Kartu (PDF)</span></button>
      </section>` : `<div class="kosong">Belum ada siswa ber-NIS.</div>`}
      <section class="card"><h2>Cara memindai</h2>
        <ol class="langkah-ikon">
          ${["Buka menu <b>Setor</b> (atau <b>Tarik</b> untuk admin).", "Ketuk tombol <b>Pindai</b> di samping kolom nama siswa, lalu izinkan kamera.", "Arahkan kamera ke QR. Nama siswa langsung terpilih."]
            .map((t, i) => `<li><span class="lencana">${SVG(IKON_LANGKAH[i])}</span><span><small>Langkah ${i + 1}</small><span>${t}</span></span></li>`).join("")}
        </ol>
        <p class="small muted" style="margin:0">Siswa juga bisa menunjukkan QR dari menu <b>Kartu saya</b> di akunnya.</p></section>`);
    if (!daftar.length) return;
    // Pratinjau meniru kartu di PDF; ‹ › untuk melihat kartu siswa lain.
    async function gambarKartu() {
      const isi = isiKelas(), s = isi[ke = (ke + isi.length) % isi.length], hal = Math.ceil(isi.length / 8);
      $("#info-kartu").innerHTML = `<b>${isi.length} kartu</b> · ${hal} halaman A4 (8 kartu seukuran KTP per halaman). Cetak, gunting, lalu bagikan ke siswa.`;
      $("#unduh-kartu span").textContent = `Unduh ${isi.length} Kartu (PDF)`;
      let qr = "";
      try { await siapQr(); qr = window.Laporan.svgQr(s.nis, "Kode QR " + s.nama); } catch (e) { /* pratinjau tanpa QR */ }
      $("#pratinjau-kartu").innerHTML = `<div class="kartu-qr">
          <div class="kartu-kepala"><img src="icons/logo-sekolah.png" alt="" width="34" height="34"><span><b>KARTU BANK SAMPAH</b><small>${esc(CFG.NAMA_SEKOLAH || "")}</small></span></div>
          <div class="kartu-badan"><div class="kartu-data"><b>${esc(s.nama)}</b><small>Kelas</small><span>${esc(s.kelas)}</span><small>NIS</small><span>${esc(s.nis)}</span></div>
            <div class="kartu-kode">${qr}</div></div>
          <div class="kartu-kaki">${esc(CFG.NAMA_PROGRAM || "Tabungan Hijau")}</div></div>
        ${isi.length > 1 ? `<div class="kartu-geser"><button type="button" class="btn-ikon" data-geser="-1" aria-label="Kartu sebelumnya">‹</button>
          <span class="small muted">Contoh ${ke + 1} dari ${isi.length}</span><button type="button" class="btn-ikon" data-geser="1" aria-label="Kartu berikutnya">›</button></div>` : ""}`;
      $$("[data-geser]").forEach((b) => b.onclick = () => { ke += Number(b.dataset.geser); gambarKartu(); });
    }
    $$("[data-kelas-kartu]").forEach((b) => b.onclick = () => {
      pilihan = b.dataset.kelasKartu; ke = 0; sessionSet("kelasKartu", pilihan);
      $$("[data-kelas-kartu]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); gambarKartu();
    });
    gambarKartu();
    $("#unduh-kartu").onclick = async (e) => {
      const tombol = e.currentTarget;
      const k = pilihan, isi = isiKelas();
      sibuk(tombol, true, "Membuat kartu…");
      try {
        await unduhKartu(isi, `Kartu-Bank-Sampah-${k ? "Kelas-" + namaFile(k) : "Semua-Kelas"}.pdf`, `Kartu Bank Sampah · ${k ? "Kelas " + k : "Semua kelas"}`);
        toast(`${isi.length} kartu diunduh`);
      } catch (x) { toast("Gagal membuat kartu: " + x.message, true); }
      finally { sibuk(tombol, false); }
    };
  }

  // Pindai QR kartu siswa dengan kamera. pilih(s) dipanggil bila cocok.
  async function pindaiKartu(daftar, pilih) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Kamera tidak tersedia di browser ini. Ketik nama siswa saja.", true); return;
    }
    const el = document.createElement("div");
    el.className = "pindai"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Pindai kartu siswa");
    el.innerHTML = `<div class="pindai-kotak"><video playsinline muted></video><i class="pindai-bingkai" aria-hidden="true"></i></div>
      <p class="pindai-teks" aria-live="polite">Membuka kamera…</p>
      <button type="button" class="btn btn-garis">Tutup</button>`;
    document.body.appendChild(el);
    const video = el.querySelector("video"), info = el.querySelector(".pindai-teks"), tombolTutup = el.querySelector("button");
    let aliran = null, jalan = true, waktu = null;
    const tombolEsc = (e) => { if (e.key === "Escape") tutup(); };
    function tutup() {
      jalan = false; clearTimeout(waktu);
      if (aliran) aliran.getTracks().forEach((t) => t.stop());
      document.removeEventListener("keydown", tombolEsc); window.removeEventListener("hashchange", tutup); el.remove();
    }
    document.addEventListener("keydown", tombolEsc);
    window.addEventListener("hashchange", tutup);
    tombolTutup.onclick = tutup; tombolTutup.focus();
    try {
      aliran = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch (e) {
      tutup();
      toast(e && e.name === "NotAllowedError" ? "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, atau ketik nama siswa."
        : "Kamera tidak bisa dibuka. Ketik nama siswa saja.", true);
      return;
    }
    if (!jalan) { aliran.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = aliran;
    try { await video.play(); } catch (e) { /* diputar otomatis saat siap */ }
    let detektor = null;
    try {
      if ("BarcodeDetector" in window && (await window.BarcodeDetector.getSupportedFormats()).includes("qr_code")) detektor = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch (e) { detektor = null; }
    if (!detektor) {
      try { await muatSkrip("vendor/jsQR.js"); } catch (e) { tutup(); toast(e.message, true); return; }
    }
    if (!jalan) return;
    info.textContent = "Arahkan kamera ke QR pada kartu siswa.";
    const kanvas = document.createElement("canvas"), g = kanvas.getContext("2d", { willReadFrequently: true });
    const AWALAN = window.Laporan.AWALAN_QR;
    let pesanTerakhir = "";
    const ulang = () => { if (jalan) waktu = setTimeout(putar, 140); };
    async function putar() {
      if (!jalan) return;
      let teks = null;
      if (video.readyState >= 2 && video.videoWidth) {
        try {
          if (detektor) { const h = await detektor.detect(video); if (h && h.length) teks = h[0].rawValue; }
          else {
            const sk = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
            kanvas.width = Math.round(video.videoWidth * sk); kanvas.height = Math.round(video.videoHeight * sk);
            g.drawImage(video, 0, 0, kanvas.width, kanvas.height);
            const d = g.getImageData(0, 0, kanvas.width, kanvas.height);
            const h = window.jsQR(d.data, kanvas.width, kanvas.height, { inversionAttempts: "dontInvert" });
            if (h) teks = h.data;
          }
        } catch (e) { teks = null; }
      }
      if (!jalan) return;
      if (teks) {
        const nis = teks.indexOf(AWALAN) === 0 ? teks.slice(AWALAN.length).trim() : null;
        const s = nis ? daftar.find((x) => String(x.nis) === nis) : null;
        if (s) {
          getar(40);
          tutup(); pilih(s); toast(`${s.nama} dipilih`); return;
        }
        const pesan = nis ? `Kartu NIS ${nis} tidak terdaftar sebagai siswa aktif.` : "Ini bukan kartu bank sampah.";
        if (pesan !== pesanTerakhir) { pesanTerakhir = pesan; info.textContent = pesan; info.classList.add("salah"); }
      }
      ulang();
    }
    putar();
  }

  // ------------------------------------------------------------ beranda
  async function halamanBeranda() {
    const now = new Date();
    const hari0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6), dari = hari0 < awalBulan(now) ? hari0 : awalBulan(now);
    const [rentang, terbaru] = await Promise.all([api.setoranAntara(dari, awalBulanBerikut(now)), api.terbaru(5)]);
    const bulanIni = rentang.filter((r) => new Date(r.waktu) >= awalBulan(now));
    const harian = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(hari0.getFullYear(), hari0.getMonth(), hari0.getDate() + i);
      const rs = rentang.filter((r) => +awalHari(new Date(r.waktu)) === +d);
      return { label: d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" }), pendek: i === 6 ? "Hari ini" : d.toLocaleDateString("id-ID", { weekday: "short" }),
        nilai: Math.round(rs.reduce((a, r) => a + r.berat_kg, 0) * 10) / 10, ket: `${rs.length} setoran`, sorot: i === 6 };
    });
    const JUDUL_7 = "7 hari terakhir · ketuk batang untuk rinciannya";
    const totalKg = bulanIni.reduce((a, r) => a + r.berat_kg, 0);
    const totalNilai = bulanIni.reduce((a, r) => a + r.nilai, 0);
    const siswaAktif = new Set(bulanIni.map((r) => r.nis ? "n:" + r.nis : "k:" + r.nama + "|" + r.kelas)).size;
    const admin = pengguna.peran === "admin";
    const namaBulan = now.toLocaleDateString("id-ID", { month: "long" });
    tampil(`
      ${kepala(sapaan(), pengguna.nama, "Bank Sampah " + (CFG.NAMA_SEKOLAH || "") + " · " + NAMA_PERAN[pengguna.peran])}
      ${ambilKilat()}
      <div class="susun">
      <section class="hero" aria-label="Ringkasan bulan ini">
        <div><div class="label">Sampah anorganik terkumpul ${esc(namaBulan)}</div><div class="big">${angkaAnim(totalKg, "kg")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(bulanIni.length, "int")}</b><span>Setoran</span></div>
          <div class="stat"><b>${angkaAnim(siswaAktif, "int")}</b><span>Siswa menyetor</span></div>
          <div class="stat"><b>${angkaAnim(harian[6].nilai, "kg")}</b><span>Hari ini</span></div>
          <div class="stat"><b>${angkaAnim(totalNilai, "rp")}</b><span>Nilai tabungan</span></div>
        </div>
        ${grafikMini("grafik-7", JUDUL_7, harian, kg)}
      </section>
      <div class="grid2">
        <a class="btn btn-utama" href="#/setor">Setor Sampah</a>
        ${admin ? `<a class="btn btn-garis" href="#/tarik">Tarik Saldo</a>` : `<a class="btn btn-garis" href="#/saldo">Lihat Saldo</a>`}
      </div>
      <div class="pintasan">
        <a href="#/rekap"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.rekap}</svg><span><b>Laporan</b><small>Rekap, PDF, Excel</small></span></a>
        ${admin ? `<a href="#/pengguna"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.kelola}</svg><span><b>Pengguna</b><small>Admin, petugas, siswa</small></span></a>`
          : `<a href="#/saldo"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.saldo}</svg><span><b>Saldo siswa</b><small>Cari &amp; lihat riwayat</small></span></a>`}
        <a href="#/peringkat"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.peringkat}</svg><span><b>Peringkat</b><small>Siswa &amp; kelas teratas</small></span></a>
        <a href="#/kartu"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.kartu}</svg><span><b>Kartu QR</b><small>Cetak kartu siswa</small></span></a>
      </div>
      </div>
      <section class="list" aria-label="Setoran terbaru"><h2>Setoran terbaru</h2>
        ${terbaru.length ? terbaru.map((r) => barisTransaksi(r, true, admin, true)).join("") : `<div class="kosong">Belum ada setoran.<a class="btn btn-utama" href="#/setor">Mulai Setor</a></div>`}
      </section>`);
    if (admin) pasangBatal(view);
    pasangStruk(view, terbaru);
    pasangGrafikMini("grafik-7", JUDUL_7, harian, kg);
  }

  // ------------------------------------------------------------ pilih siswa (dipakai Setor & Tarik)
  function pasangPencarian(input, wadah, daftar, pilih, tampilSaldo) {
    input.oninput = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { wadah.innerHTML = ""; return; }
      const cocok = daftar.filter((s) => cocokSiswa(s, q)).slice(0, 6);
      wadah.innerHTML = cocok.length ? cocok.map((s) => `<button type="button" class="row" data-siswa="${esc(s.siswa_id)}">
          ${lencanaSiswa(s.nama)}<span class="kiri"><span class="nama">${esc(s.nama)}</span><span class="ket">Kelas ${esc(s.kelas)}${s.nis ? " · NIS " + esc(s.nis) : ""}</span></span>
          ${tampilSaldo ? `<span class="kanan">${esc(rupiah(s.saldo))}</span>` : ""}</button>`).join("")
        : `<div class="kosong">Siswa tidak ditemukan.</div>`;
      $$("[data-siswa]", wadah).forEach((b) => b.onclick = () => pilih(daftar.find((s) => s.siswa_id === b.dataset.siswa)));
    };
  }

  // ------------------------------------------------------------ setor
  async function halamanSetor(siswaAwal) {
    const [jenis, daftar] = await Promise.all([api.jenis(), api.saldo()]);
    let pilihSiswa = siswaAwal ? daftar.find((s) => s.siswa_id === siswaAwal) || null : null;
    let pilihJenis = null;
    tampil(`
      ${kepala("Input setoran", "Catat setoran sampah")}
      <div id="struk-terakhir"></div>
      <ol class="tahap" aria-label="Langkah setoran">
        ${["Siswa", "Jenis", "Berat"].map((t, i) => `<li data-tahap="${i}"><span>${i + 1}</span>${t}</li>`).join("")}</ol>
      <form class="card" id="form-setor" novalidate>
        <div class="field">
          <label for="cari-siswa">Nama siswa</label>
          <div id="siswa-terpilih"></div>
          <div class="cari-pindai" id="blok-cari">
            <input class="input" id="cari-siswa" type="search" placeholder="Ketik nama, kelas, atau NIS" autocomplete="off">
            <button type="button" class="btn-pindai" id="pindai" aria-label="Pindai kartu QR siswa">${IKON_KAMERA}<span>Pindai</span></button></div>
          <div class="list" id="hasil-siswa"></div>
        </div>
        <div class="field"><div class="lbl" id="lbl-jenis">Jenis sampah</div>
          <div class="pilihan" role="group" aria-labelledby="lbl-jenis">
            ${jenis.map((j) => `<button type="button" class="pil" data-jenis="${j.id}" aria-pressed="false">
              ${lencanaJenis(j.nama)}<b>${esc(j.nama)}</b><span>${j.harga_per_kg ? esc(rupiah(j.harga_per_kg)) + "/kg" : "Harga belum diisi"}</span></button>`).join("")}
          </div></div>
        <div class="field"><label for="berat">Berat (kg)</label>
          <input class="input input-besar" id="berat" inputmode="decimal" placeholder="0,0" autocomplete="off">
          <div class="langkah-berat" role="group" aria-label="Ubah berat cepat">
            ${[-0.5, 0.1, 0.5, 1, 5].map((d) => `<button type="button" class="chip" data-tambah="${d}" aria-label="${d < 0 ? "Kurangi" : "Tambah"} ${kg(Math.abs(d))}">${d < 0 ? "−" : "+"}${esc(String(Math.abs(d)).replace(".", ","))}</button>`).join("")}
          </div></div>
        <div class="ringkas"><div><div class="small muted">Perkiraan nilai setoran</div><div class="small muted" id="rumus">Pilih jenis dan isi berat</div></div>
          <div class="nilai" id="nilai">Rp 0</div></div>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-utama" type="submit">Simpan Setoran</button>
      </form>`);

    const cari = $("#cari-siswa");
    function gambarSiswa() {
      $("#siswa-terpilih").innerHTML = pilihSiswa ? `<div class="terpilih">${lencanaSiswa(pilihSiswa.nama)}<div class="terpilih-isi"><b>${esc(pilihSiswa.nama)}</b>
        <div class="small muted">Kelas ${esc(pilihSiswa.kelas)}${pilihSiswa.nis ? " · NIS " + esc(pilihSiswa.nis) : ""} · saldo ${esc(rupiah(pilihSiswa.saldo))}</div></div>
        <button type="button" class="btn-teks" id="ganti-siswa">Ganti</button></div>` : "";
      $("#blok-cari").hidden = !!pilihSiswa;
      $("#hasil-siswa").innerHTML = "";
      if (pilihSiswa) $("#ganti-siswa").onclick = () => { pilihSiswa = null; gambarSiswa(); cari.value = ""; cari.focus(); };
      tahap();
    }
    // Tandai langkah yang sudah lengkap; tombol simpan menampilkan nilainya.
    function tahap() {
      const b = angka($("#berat").value), j = jenis.find((x) => x.id === pilihJenis);
      const ok = [!!pilihSiswa, !!pilihJenis, b > 0], aktif = ok.indexOf(false);
      $$("[data-tahap]").forEach((li, i) => { li.classList.toggle("selesai", ok[i]); li.classList.toggle("aktif", i === aktif); });
      const t = $('#form-setor button[type="submit"]');
      if (t && !t.disabled) t.textContent = ok.every(Boolean) && j ? `Simpan Setoran · ${rupiah(Math.round(b * j.harga_per_kg))}` : "Simpan Setoran";
    }
    pasangPencarian(cari, $("#hasil-siswa"), daftar, (s) => { pilihSiswa = s; gambarSiswa(); $("#berat").focus(); }, false);
    $("#pindai").onclick = () => pindaiKartu(daftar, (s) => { pilihSiswa = s; gambarSiswa(); });
    function hitung() {
      const b = angka($("#berat").value);
      const j = jenis.find((x) => x.id === pilihJenis), lama = $("#nilai").textContent;
      if (j && b > 0) {
        $("#nilai").textContent = rupiah(Math.round(b * j.harga_per_kg));
        $("#rumus").textContent = `${rupiah(j.harga_per_kg)}/kg × ${kg(b)}`;
      } else { $("#nilai").textContent = "Rp 0"; $("#rumus").textContent = "Pilih jenis dan isi berat"; }
      const n = $("#nilai");
      if (n.textContent !== lama) { n.classList.remove("detak"); void n.offsetWidth; n.classList.add("detak"); }
      tahap();
    }
    $$("[data-tambah]").forEach((b) => b.onclick = () => {
      const v = Math.max(0, Math.min(500, Math.round(((angka($("#berat").value) || 0) + Number(b.dataset.tambah)) * 100) / 100));
      $("#berat").value = v ? String(v).replace(".", ",") : "";
      getar(10); hitung();
    });
    $$("[data-jenis]").forEach((b) => b.onclick = () => {
      pilihJenis = Number(b.dataset.jenis);
      $$("[data-jenis]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      hitung();
    });
    $("#berat").oninput = hitung;
    gambarSiswa();

    $("#form-setor").onsubmit = async (ev) => {
      ev.preventDefault();
      const err = $("#err"); err.textContent = "";
      const berat = angka($("#berat").value);
      if (!pilihSiswa) { err.textContent = "Pilih siswa dulu."; return cari.focus(); }
      if (!pilihJenis) { err.textContent = "Pilih jenis sampah."; return; }
      if (!(Math.round(berat * 100) / 100 > 0) || berat > 500) { err.textContent = "Isi berat antara 0,01 dan 500 kg."; return $("#berat").focus(); }
      const tombol = ev.target.querySelector('button[type="submit"]');
      sibuk(tombol, true);
      try {
        const beratKg = Math.round(berat * 100) / 100;
        const hasil = await api.setor({ siswa_id: pilihSiswa.siswa_id, jenis_id: pilihJenis, berat_kg: beratKg });
        rayakan(`+${rupiah(hasil.nilai)}`, `${pilihSiswa.nama} · ${kg(berat)} tersimpan`);
        pilihSiswa.saldo += hasil.nilai;
        const struk = { ...hasil, nama: pilihSiswa.nama, kelas: pilihSiswa.kelas, nis: pilihSiswa.nis,
          jenis: jenis.find((x) => x.id === pilihJenis).nama, berat_kg: beratKg, saldo: pilihSiswa.saldo };
        $("#struk-terakhir").innerHTML = `<section class="card struk-terakhir" role="status"><div><b>Tersimpan: ${esc(struk.nama)}</b>
          <div class="small muted">${esc(struk.jenis)} ${esc(kg(beratKg))} · +${esc(rupiah(hasil.nilai))} · saldo ${esc(rupiah(struk.saldo))}</div></div>
          <button type="button" class="btn btn-garis" id="lihat-struk">Struk</button></section>`;
        $("#lihat-struk").onclick = () => bukaStruk(struk);
        pilihSiswa = null; gambarSiswa(); cari.value = ""; $("#berat").value = ""; hitung();
      } catch (e) { err.textContent = e.message; }
      finally { sibuk(tombol, false); tahap(); }
    };
  }

  // ------------------------------------------------------------ tarik (admin)
  async function halamanTarik(siswaAwal) {
    const [daftar, terakhir] = await Promise.all([api.saldo(), api.penarikanTerbaru(5)]);
    let pilih = siswaAwal ? daftar.find((s) => s.siswa_id === siswaAwal) || null : null;
    tampil(`${kepala("Tarik saldo", "Penarikan tabungan siswa", "Saldo siswa langsung berkurang setelah penarikan disimpan.")}
      ${ambilKilat()}
      <div id="isi-tarik"></div>
      <section class="list" aria-label="Penarikan terakhir"><h2>Penarikan terakhir</h2>
        ${terakhir.length ? terakhir.map((r) => barisTransaksi(r, true, true, true)).join("") : `<div class="kosong">Belum ada penarikan.</div>`}
      </section>`);

    function render() {
      const isi = $("#isi-tarik");
      if (!pilih) {
        // Pintasan: siswa dengan saldo terbesar (yang paling mungkin menarik).
        const teratas = daftar.filter((s) => s.saldo > 0).sort((a, b) => b.saldo - a.saldo).slice(0, 4);
        isi.innerHTML = `<div class="card"><div class="field"><label for="cari-tarik">Pilih siswa</label>
          <div class="cari-pindai"><input class="input" id="cari-tarik" type="search" placeholder="Ketik nama, kelas, atau NIS" autocomplete="off">
            <button type="button" class="btn-pindai" id="pindai" aria-label="Pindai kartu QR siswa">${IKON_KAMERA}<span>Pindai</span></button></div></div>
          <div class="list" id="hasil-tarik"></div>
          ${teratas.length ? `<div class="pintas-siswa"><div class="lbl small muted">Saldo terbesar</div>
            <div class="pintas-grid">${teratas.map((s) => `<button type="button" class="pintas" data-pintas="${esc(s.siswa_id)}">${lencanaSiswa(s.nama)}
              <span><b>${esc(s.nama)}</b><small>Kelas ${esc(s.kelas)}</small><em>${esc(rupiah(s.saldo))}</em></span></button>`).join("")}</div></div>` : ""}</div>`;
        pasangPencarian($("#cari-tarik"), $("#hasil-tarik"), daftar, (s) => { pilih = s; render(); }, true);
        $$("[data-pintas]").forEach((b) => b.onclick = () => { pilih = daftar.find((s) => s.siswa_id === b.dataset.pintas); render(); });
        $("#cari-tarik").addEventListener("input", (e) => { const p = $(".pintas-siswa"); if (p) p.hidden = !!e.target.value.trim(); });
        $("#pindai").onclick = () => pindaiKartu(daftar, (s) => { pilih = s; render(); });
        return;
      }
      const cepat = [5000, 10000, 20000, 50000].filter((v) => v < pilih.saldo);
      isi.innerHTML = `<section class="hero" aria-label="Saldo siswa">
          <div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
            <div class="tarik-siswa">${lencanaSiswa(pilih.nama)}<div><div style="font-size:18px;font-weight:700">${esc(pilih.nama)}</div><div class="label">Kelas ${esc(pilih.kelas)}${pilih.nis ? " · NIS " + esc(pilih.nis) : ""}</div></div></div>
            <button type="button" class="badge" id="ganti" style="border:none;color:#fff;cursor:pointer;min-height:36px">Ganti siswa</button></div>
          <div><div class="label">Saldo saat ini</div><div class="big">${angkaAnim(pilih.saldo, "rp")}</div></div>
        </section>
        ${pilih.saldo <= 0 ? `<div class="kosong">Saldo siswa ini kosong, belum bisa ditarik.</div>` : `
        <form class="card" id="form-tarik" novalidate>
          <div class="field"><label for="jumlah">Jumlah penarikan (Rp)</label>
            <input class="input input-besar" id="jumlah" inputmode="numeric" placeholder="0" autocomplete="off"></div>
          <div class="chips" role="group" aria-label="Isi cepat">
            ${cepat.map((v) => `<button type="button" class="chip" data-isi="${v}" aria-pressed="false">${esc(rupiah(v))}</button>`).join("")}
            <button type="button" class="chip" data-isi="${pilih.saldo}" aria-pressed="false">Semua saldo</button></div>
          <div class="field"><label for="ket">Keterangan (opsional)</label>
            <input class="input" id="ket" placeholder="Misal: diambil tunai" autocomplete="off"></div>
          <div class="ringkas"><div><div class="small muted">Sisa saldo setelah ditarik</div>
            <div class="small muted" id="rumus-tarik">${esc(rupiah(pilih.saldo))} − Rp 0</div></div>
            <div class="nilai" id="sisa">${esc(rupiah(pilih.saldo))}</div>
            <div class="bar sisa-bar" aria-hidden="true"><i id="bar-sisa" style="width:100%"></i></div></div>
          <div class="pesan-error" id="err" role="alert"></div>
          <div id="konfirmasi"></div>
          <button class="btn btn-utama" type="submit" id="tombol-tarik">Tarik Saldo</button>
        </form>`}`;
      hidupkan(isi);
      $("#ganti").onclick = () => { pilih = null; render(); $("#cari-tarik").focus(); };
      if (pilih.saldo <= 0) return;
      const jumlahEl = $("#jumlah");
      function hitung() {
        const j = rupiahInput(jumlahEl.value) || 0, sisa = pilih.saldo - j;
        $("#sisa").textContent = rupiah(sisa);
        $("#sisa").classList.toggle("sisa-minus", sisa < 0);
        $("#bar-sisa").style.width = Math.max(0, Math.min(100, sisa / pilih.saldo * 100)) + "%";
        $("#bar-sisa").classList.toggle("habis", sisa < 0);
        $$("[data-isi]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.isi) === j)));
        $("#rumus-tarik").textContent = `${rupiah(pilih.saldo)} − ${rupiah(j)}`;
        $("#konfirmasi").innerHTML = ""; $("#tombol-tarik").hidden = false;
      }
      jumlahEl.oninput = hitung;
      $$("[data-isi]").forEach((b) => b.onclick = () => { jumlahEl.value = Number(b.dataset.isi).toLocaleString("id-ID"); hitung(); });
      $("#form-tarik").onsubmit = (ev) => {
        ev.preventDefault();
        const jumlah = rupiahInput(jumlahEl.value), err = $("#err"); err.textContent = "";
        if (!(jumlah > 0)) { err.textContent = "Isi jumlah penarikan."; return jumlahEl.focus(); }
        if (jumlah > pilih.saldo) { err.textContent = "Melebihi saldo (" + rupiah(pilih.saldo) + ")."; return jumlahEl.focus(); }
        $("#tombol-tarik").hidden = true;
        $("#konfirmasi").innerHTML = `<div class="konfirmasi" role="alertdialog" aria-labelledby="judul-konf">
          <b id="judul-konf">Tarik ${esc(rupiah(jumlah))} dari saldo ${esc(pilih.nama)}?</b>
          <div class="small">Saldo berubah dari ${esc(rupiah(pilih.saldo))} menjadi <b>${esc(rupiah(pilih.saldo - jumlah))}</b>. Pastikan uang sudah diserahkan ke siswa.</div>
          <div class="grid2"><button type="button" class="btn btn-garis" id="konf-batal">Batal</button>
            <button type="button" class="btn btn-hijau" id="konf-ya">Ya, tarik</button></div></div>`;
        $("#konf-ya").focus();
        $("#konf-batal").onclick = () => { $("#konfirmasi").innerHTML = ""; $("#tombol-tarik").hidden = false; };
        $("#konf-ya").onclick = async (e) => {
          sibuk(e.target, true, "Memproses…"); $("#konf-batal").disabled = true;
          try {
            await api.tarik({ siswa_id: pilih.siswa_id, jumlah, keterangan: $("#ket").value.trim() });
          } catch (x) { err.textContent = x.message; $("#konfirmasi").innerHTML = ""; $("#tombol-tarik").hidden = false; return; }
          // Penarikan sudah tersimpan. Kalau memuat ulang gagal, jangan tampilkan seolah penarikan gagal
          // (bisa membuat admin menarik dua kali).
          kilat = `Berhasil menarik ${rupiah(jumlah)}. Saldo ${pilih.nama} sekarang ${rupiah(pilih.saldo - jumlah)}.`;
          rayakan(`−${rupiah(jumlah)}`, `Saldo ${pilih.nama} sekarang ${rupiah(pilih.saldo - jumlah)}`);
          try { await halamanTarik(pilih.siswa_id); }
          catch (x) { tampil(`<div class="kilat" role="status">${esc(kilat)}</div><div class="card"><p class="muted" style="margin:0">Penarikan sudah tersimpan, tetapi halaman gagal dimuat ulang: ${esc(x.message)}</p>
            <a class="btn btn-garis" href="#/beranda">Ke Beranda</a></div>`); kilat = ""; }
        };
      };
    }
    render();
    pasangBatal(view);
  }

  // ------------------------------------------------------------ saldo
  async function halamanSaldo() {
    const daftar = await api.saldo();
    const total = daftar.reduce((a, s) => a + s.saldo, 0);
    const kelasAda = [...new Set(daftar.map((s) => s.kelas))].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
    let kelas = sessionGet("kelasSaldo") || "", urut = sessionGet("urutSaldo") || "nama";
    if (!kelasAda.includes(kelas)) kelas = "";
    tampil(`${kepala("Saldo siswa", "Tabungan sampah", daftar.length + " siswa · total saldo " + rupiah(total))}
      <div class="field"><label for="cari">Cari siswa</label>
        <input class="input" id="cari" type="search" placeholder="Nama, kelas, atau NIS" autocomplete="off"></div>
      ${kelasAda.length > 1 ? `<div class="saring" role="group" aria-label="Saring kelas">
        ${["", ...kelasAda].map((k) => `<button type="button" class="chip" data-kelas="${esc(k)}" aria-pressed="${k === kelas}">${k ? esc(k) : "Semua kelas"}</button>`).join("")}</div>` : ""}
      <div class="baris-urut"><span class="small muted" id="jumlah" aria-live="polite"></span>
        <div class="segmen kecil" role="group" aria-label="Urutkan">
          <button type="button" data-urut="nama" aria-pressed="${urut === "nama"}">A–Z</button>
          <button type="button" data-urut="saldo" aria-pressed="${urut === "saldo"}">Saldo terbesar</button></div></div>
      <div class="list" id="daftar"></div>`);
    function gambar() {
      const q = $("#cari").value.trim().toLowerCase();
      const cocok = daftar.filter((s) => (!q || cocokSiswa(s, q)) && (!kelas || s.kelas === kelas));
      if (urut === "saldo") cocok.sort((a, b) => b.saldo - a.saldo || a.nama.localeCompare(b.nama, "id"));
      $("#jumlah").textContent = cocok.length + " siswa · " + rupiah(cocok.reduce((a, s) => a + s.saldo, 0));
      $("#daftar").innerHTML = cocok.length ? cocok.map((s) => `<a class="row" href="#/saldo/${encodeURIComponent(s.siswa_id)}">
        ${lencanaSiswa(s.nama)}<span class="kiri"><span class="nama">${esc(s.nama)}</span><span class="ket">Kelas ${esc(s.kelas)} · ${esc(kg(s.total_kg))}</span></span>
        <span class="kanan">${esc(rupiah(s.saldo))}</span></a>`).join("")
        : `<div class="kosong">${daftar.length ? "Tidak ada yang cocok." : "Belum ada siswa. Admin bisa menambahkan di menu Kelola > Pengguna."}</div>`;
    }
    $("#cari").oninput = gambar;
    $$("[data-kelas]").forEach((b) => b.onclick = () => {
      kelas = b.dataset.kelas; sessionSet("kelasSaldo", kelas);
      $$("[data-kelas]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); gambar();
    });
    $$("[data-urut]").forEach((b) => b.onclick = () => {
      urut = b.dataset.urut; sessionSet("urutSaldo", urut);
      $$("[data-urut]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); gambar();
    });
    gambar();
  }

  async function halamanDetailSaldo(id) {
    const [s, riwayat] = await Promise.all([api.saldoSatu(id), api.riwayat(id)]);
    if (!s) throw new Error("Siswa tidak ditemukan.");
    const admin = pengguna.peran === "admin";
    const lv = hitungLevel(s.total_kg);
    tampil(`<a href="#/saldo" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Semua siswa</a>
      ${ambilKilat()}
      <section class="hero">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
          <div class="tarik-siswa">${lencanaSiswa(s.nama)}<div><div style="font-size:18px;font-weight:700">${esc(s.nama)}</div><div class="label">Kelas ${esc(s.kelas)}${s.nis ? " · NIS " + esc(s.nis) : ""}</div></div></div>
          <span class="badge">${esc(lv.nama)}</span></div>
        <div><div class="label">Saldo tabungan</div><div class="big">${angkaAnim(s.saldo, "rp")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(s.total_kg, "kg")}</b><span>Sampah disetor</span></div>
          <div class="stat"><b>${angkaAnim(s.total_tarik, "rp")}</b><span>Sudah ditarik</span></div>
        </div>
      </section>
      <div class="${admin ? "grid2" : ""}">
        <a class="btn btn-utama" href="#/setor/${encodeURIComponent(s.siswa_id)}">${IKON_SVG("setor")} Setor</a>
        ${admin ? `<a class="btn btn-garis" href="#/tarik/${encodeURIComponent(s.siswa_id)}">${IKON_SVG("tarik")} Tarik Saldo</a>` : ""}
      </div>
      <div class="grid2">
        <button class="btn btn-garis" id="unduh-buku" type="button" aria-label="Unduh buku tabungan (PDF)">${IKON_UNDUH} Buku Tabungan</button>
        <button class="btn btn-garis" id="unduh-kartu" type="button" aria-label="Unduh kartu QR (PDF)" ${s.nis ? "" : "disabled"}>${IKON_SVG("kartu")} Kartu QR</button>
      </div>
      ${bagianRiwayat(riwayat)}`);
    pasangRiwayat(riwayat, { bisaBatal: admin, tampilPetugas: true, tambahan: { nama: s.nama, kelas: s.kelas, nis: s.nis } });
    $("#unduh-buku").onclick = () => unduhBuku(s, riwayat);
    $("#unduh-kartu").onclick = async (e) => {
      const tombol = e.currentTarget;
      sibuk(tombol, true, "Membuat…");
      try { await unduhKartu([s], `Kartu-Bank-Sampah-${namaFile(s.nama)}.pdf`, `Kartu Bank Sampah · ${s.nama}`); toast("Kartu QR diunduh"); }
      catch (x) { toast("Gagal membuat kartu: " + x.message, true); }
      finally { sibuk(tombol, false); }
    };
  }

  // ------------------------------------------------------------ rekap & laporan
  const IKON_BERKAS = {
    pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 17v-3M12 17v-6M16 17v-4"/></svg>',
    xlsx: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>'
  };
  function svgDonat(lap) {
    const R = 66, C = 2 * Math.PI * R; let off = 0;
    const seg = lap.perJenis.map((j, i) => {
      const len = j.porsi * C, celah = lap.perJenis.length > 1 ? 2.5 : 0;
      const el = `<circle class="seg" data-seg="${i}" cx="90" cy="90" r="${R}" fill="none" stroke="${j.warna}" stroke-width="28"
        stroke-dasharray="${Math.max(0.5, len - celah).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 90 90)"/>`;
      off += len; return el;
    }).join("");
    return `<div class="donat"><svg viewBox="0 0 180 180" role="img" aria-label="Diagram komposisi jenis sampah: ${esc(lap.perJenis.map((j) => j.nama + " " + Math.round(j.porsi * 100) + " persen").join(", "))}">
      <circle cx="90" cy="90" r="${R}" fill="none" stroke="#EEF3EA" stroke-width="28"/>${seg}</svg>
      <div class="donat-tengah"><b id="donat-nilai">${esc(kg(lap.ringkas.totalKg))}</b><span id="donat-label">total sampah</span></div></div>`;
  }

  const JENIS_REKAP = { hari: "Harian", minggu: "Mingguan", bulan: "Bulanan", tahun: "Tahunan" };
  async function halamanRekap() {
    const now = new Date(), L0 = window.Laporan;
    const kodeTgl = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const jenis = JENIS_REKAP[sessionGet("jenisRekap")] ? sessionGet("jenisRekap") : "bulan";
    const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sessionGet("tglRekap") || "");
    let tgl = cocok ? new Date(+cocok[1], +cocok[2] - 1, +cocok[3]) : now;
    if (isNaN(tgl) || tgl > now) tgl = now;
    const { dari, sampai, pendek: labelPeriode } = L0.rentangPeriode(jenis, tgl);
    // Periode yang masih berjalan dibandingkan dengan rentang yang sama panjang di periode sebelumnya.
    const lalu = L0.rentangPeriode(jenis, new Date(dari.getFullYear(), dari.getMonth(), dari.getDate() - 1));
    const berjalan = sampai > now;
    const batasLalu = berjalan ? new Date(Math.min(+lalu.sampai, +lalu.dari + (now - dari))) : lalu.sampai;
    const [setoran, penarikan, saldo, setoranLalu] = await Promise.all([api.setoranAntara(dari, sampai), api.penarikanAntara(dari, sampai), api.saldo(),
      api.setoranAntara(lalu.dari, batasLalu)]);
    const lap = L0.susun({ setoran, penarikan, saldo, dari, jenis, cfg: CFG });
    const r = lap.ringkas;
    const maksMinggu = Math.max(...lap.rincian.map((x) => x.kg), 0.001);
    const mgSibuk = lap.rincian.reduce((a, x, i) => (x.kg > lap.rincian[a].kg ? i : a), 0);
    const maksKelas = lap.perKelas.length ? lap.perKelas[0].kg : 1;
    const bisaMaju = sampai <= now;
    const kgLalu = setoranLalu.reduce((a, x) => a + Number(x.berat_kg || 0), 0);
    const persen = kgLalu > 0 ? Math.round((r.totalKg - kgLalu) / kgLalu * 100) : null;
    const tren = !(r.totalKg > 0 || kgLalu > 0) ? ""
      : `<div class="tren${persen > 0 || persen === null ? " naik" : persen < 0 ? " turun" : ""}">${persen === null ? "Baru · periode sebelumnya kosong"
        : `<b>${persen > 0 ? "▲" : persen < 0 ? "▼" : "="} ${Math.abs(persen)}%</b> dibanding ${esc(lalu.pendek)}${berjalan && batasLalu < lalu.sampai
          ? ` s.d. ${esc(jenis === "hari" ? batasLalu.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : batasLalu.toLocaleDateString("id-ID", { day: "numeric", month: "short" }))}` : ""} (${esc(kg(kgLalu))})`}</div>`;
    const thIni = now.getFullYear();
    const inputPeriode = jenis === "tahun"
      ? `<select id="bulan" aria-label="Pilih tahun">${Array.from({ length: 10 }, (_, i) => thIni - i).concat(dari.getFullYear() < thIni - 9 ? [dari.getFullYear()] : [])
          .map((t) => `<option value="${t}-01-01"${t === dari.getFullYear() ? " selected" : ""}>${t}</option>`).join("")}</select>`
      : jenis === "bulan"
        ? `<input id="bulan" type="month" value="${kodeTgl(dari).slice(0, 7)}" max="${kodeTgl(now).slice(0, 7)}" aria-label="Pilih bulan">`
        : `<input id="bulan" type="date" value="${kodeTgl(jenis === "hari" ? dari : tgl)}" max="${kodeTgl(now)}" aria-label="${jenis === "hari" ? "Pilih tanggal" : "Pilih salah satu hari di minggu itu"}">`;
    const SATUAN = { hari: "Hari", minggu: "Minggu", bulan: "Bulan", tahun: "Tahun" }[jenis];
    const daftarKelas = Array.from(new Set(saldo.map((s) => s.kelas).filter(Boolean))).sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
    const kelasLap = daftarKelas.includes(sessionGet("kelasLaporan")) ? sessionGet("kelasLaporan") : "";

    tampil(`${kepala("Rekap & laporan", "Dampak " + lap.periode, CFG.NAMA_SEKOLAH)}
      <div class="segmen jenis-rekap" role="group" aria-label="Jenis laporan">
        ${Object.keys(JENIS_REKAP).map((k) => `<button type="button" data-jenis="${k}" aria-pressed="${k === jenis}">${JENIS_REKAP[k]}</button>`).join("")}
      </div>
      <div class="pilih-bulan">
        <button type="button" class="btn-ikon" id="bulan-mundur" aria-label="${SATUAN} sebelumnya">‹</button>
        <label class="input bulan-label" for="bulan"><span>${esc(labelPeriode)}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
          ${inputPeriode}</label>
        <button type="button" class="btn-ikon" id="bulan-maju" aria-label="${SATUAN} berikutnya" ${bisaMaju ? "" : "disabled"}>›</button>
      </div>
      <section class="hero" aria-label="Ringkasan">
        <div><div class="label">Total sampah anorganik</div><div class="big">${angkaAnim(r.totalKg, "kg")}</div>${tren}</div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(r.jumlahSetor, "int")}</b><span>Setoran</span></div>
          <div class="stat"><b>${angkaAnim(r.siswaTerlibat, "int")}</b><span>Siswa terlibat</span></div>
          <div class="stat"><b>${angkaAnim(r.totalNilai, "rp")}</b><span>Nilai tabungan</span></div>
          <div class="stat"><b>${angkaAnim(r.totalTarik, "rp")}</b><span>Ditarik</span></div>
        </div>
      </section>
      <section class="card"><h2>Unduh laporan ${esc(lap.namaJenis.toLowerCase())} · ${esc(lap.periode)}</h2>
        <p class="small muted" style="margin:0">Untuk arsip sekolah dan laporan hibah. Berisi ringkasan, diagram, rincian setoran, penarikan, dan saldo seluruh siswa.</p>
        <div class="unduh-grid">
          <button type="button" class="unduh utama" data-unduh="pdf">${IKON_BERKAS.pdf}<span><b>PDF</b><small>Dengan diagram, siap cetak</small></span></button>
          <button type="button" class="unduh" data-unduh="xlsx">${IKON_BERKAS.xlsx}<span><b>Excel</b><small>4 lembar, siap diolah &amp; dicetak</small></span></button>
        </div></section>
      <section class="card"><h2>Laporan per kelas</h2>
        <p class="small muted" style="margin:0">Untuk wali kelas: daftar siswa satu kelas dengan setoran ${esc(lap.periode)}, total sampah, saldo, siswa yang belum menyetor, dan kolom tanda tangan.</p>
        ${daftarKelas.length ? `<div class="field"><label for="kelas-lap">Kelas</label>
          <select class="input" id="kelas-lap">
            <option value="">Semua kelas (${daftarKelas.length} kelas, tiap kelas satu halaman)</option>
            ${daftarKelas.map((k) => `<option value="${esc(k)}"${k === kelasLap ? " selected" : ""}>Kelas ${esc(k)} (${saldo.filter((s) => s.kelas === k).length} siswa)</option>`).join("")}
          </select></div>
        <button class="btn btn-garis" id="unduh-kelas" type="button">${IKON_UNDUH} Unduh Laporan Kelas (PDF)</button>`
        : `<div class="kosong">Belum ada siswa terdaftar.</div>`}
      </section>
      ${setoran.length ? `
      ${kartuDampak(lap.perJenis, "Dampak lingkungan " + lap.periode)}
      ${lap.rincian.length ? `<section class="card"><h2>${esc(lap.judulRincian)}</h2><p class="small muted" style="margin:0">Ketuk batang untuk melihat rinciannya.</p>
        <div class="kolom-grafik${lap.rincian.length > 8 ? " rapat" : ""}" role="group" aria-label="Berat sampah ${esc(lap.judulRincian.toLowerCase())}">
          ${lap.rincian.map((m, i) => `<button type="button" class="kolom${i === mgSibuk ? " sibuk" : ""}" data-mg="${i}" aria-pressed="${i === mgSibuk}" aria-label="${esc(m.label + ", " + kg(m.kg))}">
            <span class="angka">${esc((Math.round(m.kg * 10) / 10).toLocaleString("id-ID"))}</span>
            <i style="height:${Math.max(2, Math.round(m.kg / maksMinggu * 100))}%"></i><span class="lbl">${esc(m.pendek)}</span></button>`).join("")}
        </div>
        <div class="detail-mg" id="detail-mg" aria-live="polite"></div></section>` : ""}
      <section class="card"><h2>Komposisi jenis sampah</h2><p class="small muted" style="margin:0">Ketuk jenis sampah untuk menyorotnya.</p>
        <div class="donat-wrap">${svgDonat(lap)}
          <div class="legenda">${lap.perJenis.map((j, i) => `<button type="button" class="leg" data-j="${i}" aria-pressed="false">
            <i style="background:${j.warna}"></i><span><b>${esc(j.nama)}</b><small>${esc(kg(j.kg))}<br>${esc(rupiah(j.nilai))}</small></span>
            <em>${Math.round(j.porsi * 100)}%</em></button>`).join("")}</div></div></section>
      <section class="card"><h2>Kelas paling aktif</h2>
        ${lap.perKelas.slice(0, 6).map((k, i) => `<div class="bar-item"><div class="atas"><b><span class="no-urut n${i + 1}">${i + 1}</span>Kelas ${esc(k.nama)}</b><span class="muted">${esc(kg(k.kg))} · ${k.siswa} siswa</span></div>
          <div class="bar"><i style="width:${Math.max(3, Math.round(k.kg / maksKelas * 100))}%${i === 0 ? ";background:var(--kuning)" : ""}"></i></div></div>`).join("")}
      </section>
      <section class="card sorotan-kartu"><h2>Sorotan</h2>
        <ul class="sorotan">${lap.sorotan.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>`
      : `<div class="kosong">Belum ada setoran pada periode ini. Laporan tetap bisa diunduh untuk melihat saldo seluruh siswa.</div>`}`);

    const pilihTgl = (d) => { sessionSet("tglRekap", kodeTgl(d > now ? now : d)); route(); };
    const geser = (n) => pilihTgl(jenis === "hari" ? new Date(dari.getFullYear(), dari.getMonth(), dari.getDate() + n)
      : jenis === "minggu" ? new Date(dari.getFullYear(), dari.getMonth(), dari.getDate() + 7 * n)
      : jenis === "tahun" ? new Date(dari.getFullYear() + n, 0, 1) : new Date(dari.getFullYear(), dari.getMonth() + n, 1));
    $("#bulan-mundur").onclick = () => geser(-1);
    $("#bulan-maju").onclick = () => geser(1);
    $$("[data-jenis]").forEach((b) => b.onclick = () => { sessionSet("jenisRekap", b.dataset.jenis); route(); });
    $("#bulan").onchange = (e) => {
      const v = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(e.target.value || "");
      if (v) pilihTgl(new Date(+v[1], +v[2] - 1, +(v[3] || 1)));
    };
    if (jenis !== "tahun") $("#bulan").onclick = (e) => { try { e.target.showPicker(); } catch (x) { /* browser lama: biarkan bawaan */ } };

    $$("[data-unduh]").forEach((b) => b.onclick = async () => {
      const t = b.dataset.unduh;
      b.classList.add("proses"); b.disabled = true;
      await new Promise((ok) => setTimeout(ok, 60));
      try {
        const L = window.Laporan, nama = `Laporan-Bank-Sampah-${lap.kodePeriode}.${t}`;
        await L.siapkan();
        L.unduh(t === "pdf" ? L.pdfLaporan(lap, { nama: pengguna.nama, peran: pengguna.peran }) : L.excelLaporan(lap), nama);
        toast(`Laporan ${t === "xlsx" ? "Excel" : "PDF"} diunduh`);
      } catch (e) { toast("Gagal membuat laporan: " + e.message, true); }
      finally { b.classList.remove("proses"); b.disabled = false; }
    });

    if ($("#unduh-kelas")) {
      $("#kelas-lap").onchange = (e) => sessionSet("kelasLaporan", e.target.value);
      $("#unduh-kelas").onclick = async (e) => {
        const tombol = e.currentTarget, k = $("#kelas-lap").value, daftar = k ? [k] : daftarKelas;
        sibuk(tombol, true, "Membuat laporan…");
        await new Promise((ok) => setTimeout(ok, 60));
        try {
          const L = window.Laporan;
          await L.siapkan();
          L.unduh(L.pdfKelas(lap, daftar, { nama: pengguna.nama, peran: pengguna.peran }),
            `Laporan-Kelas-${k ? namaFile(k) : "Semua"}-${lap.kodePeriode}.pdf`);
          toast(k ? `Laporan kelas ${k} diunduh` : `Laporan ${daftar.length} kelas diunduh`);
        } catch (x) { toast("Gagal membuat laporan: " + x.message, true); }
        finally { sibuk(tombol, false); }
      };
    }

    if (!setoran.length) return;
    function pilihMinggu(i) {
      const m = lap.rincian[i];
      if (!m) return;
      $$("[data-mg]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.mg) === i)));
      $("#detail-mg").innerHTML = `<b>${esc(m.label)}</b> <span class="muted">(${esc(m.rentang)})</span><br>
        ${esc(kg(m.kg))} dari ${m.setoran} setoran · nilai ${esc(rupiah(m.nilai))}`;
    }
    $$("[data-mg]").forEach((b) => b.onclick = () => pilihMinggu(Number(b.dataset.mg)));
    if (lap.rincian.length) pilihMinggu(mgSibuk);

    let aktif = -1;
    function sorotJenis(i) {
      aktif = aktif === i ? -1 : i;
      $$(".seg").forEach((c) => c.classList.toggle("redup", aktif >= 0 && Number(c.dataset.seg) !== aktif));
      $$("[data-j]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.j) === aktif)));
      const j = lap.perJenis[aktif];
      $("#donat-nilai").textContent = j ? Math.round(j.porsi * 100) + "%" : kg(r.totalKg);
      $("#donat-label").textContent = j ? `${j.nama} · ${kg(j.kg)}` : "total sampah";
    }
    $$("[data-j]").forEach((b) => b.onclick = () => sorotJenis(Number(b.dataset.j)));
    $$(".seg").forEach((c) => c.addEventListener("click", () => sorotJenis(Number(c.dataset.seg))));
  }

  // ------------------------------------------------------------ pengguna (admin)
  async function halamanPengguna() {
    const daftar = await api.daftarPengguna();
    let filter = sessionGet("filterPengguna") || "semua";
    const jumlah = (p) => daftar.filter((u) => p === "semua" || u.peran === p).length;
    tampil(`<a href="#/kelola" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Kelola</a>
      ${kepala("Kelola pengguna", "Akun aplikasi", `${jumlah("admin")} admin · ${jumlah("petugas")} petugas · ${jumlah("siswa")} siswa`)}
      ${ambilKilat()}
      <div class="grid2">
        <a class="btn btn-utama" href="#/pengguna/baru">${SVG('<path d="M12 5v14M5 12h14"/>').replace("<svg", '<svg class="ikon"')} Tambah Akun</a>
        <a class="btn btn-garis" href="#/pengguna/impor">${SVG('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 18v-6M9 15l3-3 3 3"/>').replace("<svg", '<svg class="ikon"')} Impor Siswa</a>
      </div>
      <div class="segmen" role="group" aria-label="Saring menurut peran">
        ${["semua", "admin", "petugas", "siswa"].map((f) => `<button type="button" data-f="${f}" aria-pressed="${f === filter}">${f === "semua" ? "Semua" : NAMA_PERAN[f]}<small class="hitung">${jumlah(f)}</small></button>`).join("")}
      </div>
      <div class="field"><label for="cari">Cari pengguna</label>
        <input class="input" id="cari" type="search" placeholder="Nama, email, NIS, atau kelas" autocomplete="off"></div>
      <div class="list" id="daftar"></div>`);
    function gambar() {
      const q = $("#cari").value.trim().toLowerCase();
      const cocok = daftar.filter((u) => (filter === "semua" || u.peran === filter) &&
        (!q || [u.nama, u.email, u.siswa && u.siswa.nis, u.siswa && u.siswa.kelas].join(" ").toLowerCase().includes(q)));
      $("#daftar").innerHTML = cocok.length ? cocok.map((u) => `<a class="row" href="#/pengguna/${encodeURIComponent(u.id)}">
          ${lencanaSiswa(u.nama)}<span class="kiri"><span class="nama">${esc(u.nama)}${u.id === pengguna.id ? ' <span class="kamu">Anda</span>' : ""}</span>
            <span class="ket"><span class="peran ${u.peran}">${NAMA_PERAN[u.peran]}</span>
            ${u.peran === "siswa" && u.siswa ? `Kelas ${esc(u.siswa.kelas)} · NIS ${esc(u.siswa.nis)}` : esc(u.email)}</span></span>
          <span class="kanan ubah"><span>Ubah</span>${SVG('<path d="M9 6l6 6-6 6"/>')}</span></a>`).join("")
        : `<div class="kosong">Tidak ada pengguna yang cocok.</div>`;
    }
    $$("[data-f]").forEach((b) => b.onclick = () => {
      filter = b.dataset.f; sessionSet("filterPengguna", filter);
      $$("[data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); gambar();
    });
    $("#cari").oninput = gambar; gambar();
  }

  async function halamanUbahPengguna(id) {
    const daftar = await api.daftarPengguna();
    const u = daftar.find((x) => x.id === id);
    if (!u) throw new Error("Akun tidak ditemukan. Mungkin sudah dihapus.");
    const tabungan = u.siswa_id ? await api.saldoSatu(u.siswa_id).catch(() => null) : null;
    halamanFormPengguna(u, tabungan);
  }

  function halamanFormPengguna(u, tabungan) {
    const baru = !u;
    const diriSendiri = !baru && u.id === pengguna.id;
    let peran = baru ? (sessionGet("peranBaru") || "siswa") : u.peran;
    tampil(`<a href="#/pengguna" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Daftar pengguna</a>
      ${kepala(baru ? "Pengguna baru" : "Ubah pengguna", baru ? "Tambah akun" : u.nama, baru ? "" : NAMA_PERAN[u.peran] + (diriSendiri ? " · akun Anda" : ""))}
      <form class="card" id="form-pengguna" novalidate>
        ${baru || u.peran !== "siswa" ? `<div class="field"><div class="lbl" id="lbl-peran">Peran</div>
          <div class="segmen" role="group" aria-labelledby="lbl-peran">
            ${(baru ? ["siswa", "petugas", "admin"] : ["petugas", "admin"]).map((p) => `<button type="button" data-peran="${p}" aria-pressed="${p === peran}" ${diriSendiri ? "disabled" : ""}>${NAMA_PERAN[p]}</button>`).join("")}
          </div>
          <div class="small muted" id="ket-peran"></div></div>` : ""}
        <div class="field"><label for="f-nama">Nama lengkap</label>
          <input class="input" id="f-nama" value="${esc(baru ? "" : u.nama)}" autocomplete="off"></div>
        <div data-untuk="siswa" class="grid2">
          <div class="field"><label for="f-kelas">Kelas</label>
            <input class="input" id="f-kelas" placeholder="X-2" value="${esc(!baru && u.siswa ? u.siswa.kelas : "")}" autocomplete="off"></div>
          <div class="field"><label for="f-nis">NIS (untuk login)</label>
            <input class="input" id="f-nis" inputmode="numeric" value="${esc(!baru && u.siswa ? u.siswa.nis : "")}" autocomplete="off"></div>
        </div>
        <div data-untuk="staf" class="field"><label for="f-email">Email (untuk login)</label>
          <input class="input" id="f-email" type="email" value="${esc(baru ? "" : u.email)}" autocomplete="off"></div>
        <div class="field"><label for="f-sandi">${baru ? "Kata sandi" : "Kata sandi baru"}</label>
          <input class="input" id="f-sandi" type="text" autocomplete="new-password" placeholder="${baru ? "Minimal 6 karakter" : "Kosongkan jika tidak diganti"}">
          <div class="small muted">Berikan kata sandi ini kepada pemilik akun. Mereka bisa menggantinya sendiri setelah masuk.</div></div>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-hijau" type="submit">${baru ? "Buat Akun" : "Simpan Perubahan"}</button>
      </form>
      ${!baru && !diriSendiri ? `<section class="card"><h2>Hapus akun</h2>
        <p class="small muted" style="margin:0">${u.peran === "siswa"
          ? `Akun dan <b>seluruh data siswa ini</b> ikut terhapus: riwayat setoran, penarikan, dan saldonya. Laporan bulan-bulan sebelumnya juga ikut berubah. Salinannya disimpan di <b>Kelola → Cadangan data</b> dan bisa dipulihkan bila salah hapus.`
          : "Pengguna ini tidak bisa login lagi. Setoran siswa yang pernah dicatatnya tetap tersimpan."}</p>
        ${tabungan ? `<div class="ringkas-hapus"><span>Saldo <b>${esc(rupiah(tabungan.saldo))}</b></span><span>Sampah disetor <b>${esc(kg(tabungan.total_kg))}</b></span><span>Sudah ditarik <b>${esc(rupiah(tabungan.total_tarik))}</b></span></div>` : ""}
        <div id="konf-hapus"></div>
        <button class="btn btn-bahaya" id="hapus" type="button">Hapus Akun</button></section>` : ""}`);

    function aturPeran() {
      const siswa = peran === "siswa";
      $$('[data-untuk="siswa"]').forEach((el) => el.hidden = !siswa);
      $$('[data-untuk="staf"]').forEach((el) => el.hidden = siswa);
      $$("[data-peran]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.peran === peran)));
      const ket = $("#ket-peran");
      if (ket) ket.textContent = { siswa: "Login dengan NIS. Hanya bisa melihat saldo dan riwayatnya sendiri.",
        petugas: "Login dengan email. Bisa mencatat setoran dan melihat saldo serta rekap.",
        admin: "Login dengan email. Semua fitur, termasuk tarik saldo, harga, dan kelola pengguna." }[peran];
    }
    $$("[data-peran]").forEach((b) => b.onclick = () => { peran = b.dataset.peran; if (baru) sessionSet("peranBaru", peran); aturPeran(); });
    aturPeran();

    $("#form-pengguna").onsubmit = async (ev) => {
      ev.preventDefault();
      const err = $("#err"); err.textContent = "";
      const d = { nama: $("#f-nama").value.trim(), password: $("#f-sandi").value };
      if (!d.nama) { err.textContent = "Nama wajib diisi."; return $("#f-nama").focus(); }
      if (peran === "siswa") {
        d.kelas = $("#f-kelas").value.trim(); d.nis = $("#f-nis").value.trim();
        if (!d.kelas || !d.nis) { err.textContent = "Kelas dan NIS wajib diisi."; return; }
      } else {
        d.email = $("#f-email").value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { err.textContent = "Isi email yang valid."; return $("#f-email").focus(); }
      }
      if ((baru || d.password) && d.password.length < 6) { err.textContent = "Kata sandi minimal 6 karakter."; return $("#f-sandi").focus(); }
      if (!d.password) delete d.password;
      const tombol = ev.target.querySelector('button[type="submit"]'); sibuk(tombol, true);
      try {
        if (baru) { await api.buatPengguna({ ...d, peran }); kilat = `Akun ${d.nama} (${NAMA_PERAN[peran]}) dibuat.`; }
        else {
          if (!diriSendiri && u.peran !== "siswa") d.peran = peran;
          await api.ubahPengguna({ id: u.id, ...d });
          kilat = `Perubahan untuk ${d.nama} disimpan.`;
          if (diriSendiri) pengguna.nama = d.nama;
        }
        pindah("#/pengguna");
      } catch (e) { err.textContent = e.message; sibuk(tombol, false); }
    };

    if ($("#hapus")) $("#hapus").onclick = () => {
      $("#hapus").hidden = true;
      $("#konf-hapus").innerHTML = `<div class="konfirmasi bahaya" role="alertdialog" aria-labelledby="judul-hapus">
        <b id="judul-hapus">Hapus akun ${esc(u.nama)}${u.peran === "siswa" ? " beserta seluruh datanya" : ""}?</b>
        <div class="small">${u.peran === "siswa" && tabungan && tabungan.saldo > 0
          ? `Saldo <b>${esc(rupiah(tabungan.saldo))}</b> yang belum ditarik ikut hilang. Kalau uangnya belum diserahkan, tarik dulu di menu Tarik. `
          : ""}${u.peran === "siswa" ? "Data bisa dipulihkan dari Cadangan data, tetapi akun loginnya harus dibuat ulang." : "Tindakan ini tidak bisa dibatalkan."}</div>
        <div class="grid2"><button type="button" class="btn btn-garis" id="batal-hapus">Batal</button>
          <button type="button" class="btn btn-bahaya" id="ya-hapus">Ya, hapus</button></div></div>`;
      $("#batal-hapus").focus();
      $("#batal-hapus").onclick = () => { $("#konf-hapus").innerHTML = ""; $("#hapus").hidden = false; };
      $("#ya-hapus").onclick = async (e) => {
        sibuk(e.target, true, "Menghapus…"); $("#batal-hapus").disabled = true;
        try { const r = await api.hapusPengguna(u.id); kilat = (r && r.pesan) || "Akun dihapus."; pindah("#/pengguna"); }
        catch (x) { toast(x.message, true); $("#konf-hapus").innerHTML = ""; $("#hapus").hidden = false; }
      };
    };
  }

  function halamanImpor() {
    tampil(`<a href="#/pengguna" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Daftar pengguna</a>
      ${kepala("Impor siswa", "Buat banyak akun siswa", "Maksimal 100 siswa sekali impor.")}
      <form class="card" id="form-impor" novalidate>
        <p class="small muted" style="margin:0">Salin dari Excel: satu siswa per baris, urutan <b>Nama, Kelas, NIS</b>. Pemisah boleh koma, titik koma, atau tab. Kalau NIS sudah ada, data siswa diperbarui dan dibuatkan akun.</p>
        <div class="field"><label for="impor">Daftar siswa</label>
          <textarea class="input" id="impor" placeholder="Aisyah Putri, X-2, 240001&#10;Bima Pratama, XI-1, 240002"></textarea></div>
        <div class="field"><div class="lbl" id="lbl-sandi">Kata sandi awal</div>
          <div class="segmen" role="group" aria-labelledby="lbl-sandi">
            <button type="button" data-mode="nis" aria-pressed="true">Sama dengan NIS</button>
            <button type="button" data-mode="sama" aria-pressed="false">Satu untuk semua</button></div></div>
        <div class="field" id="blok-sandi-sama" hidden><label for="sandi-sama">Kata sandi untuk semua siswa</label>
          <input class="input" id="sandi-sama" type="text" placeholder="Minimal 6 karakter" autocomplete="off"></div>
        <p class="small muted" style="margin:0">Minta siswa mengganti kata sandi setelah pertama kali masuk.</p>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-hijau" type="submit">Impor dan Buat Akun</button>
      </form>
      <div id="hasil-impor"></div>`);
    let mode = "nis";
    $$("[data-mode]").forEach((b) => b.onclick = () => {
      mode = b.dataset.mode;
      $$("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("#blok-sandi-sama").hidden = mode !== "sama";
    });
    $("#form-impor").onsubmit = async (ev) => {
      ev.preventDefault();
      const err = $("#err"); err.textContent = ""; $("#hasil-impor").innerHTML = "";
      const baris = $("#impor").value.split(/\r?\n/).map((b) => b.trim()).filter(Boolean);
      // Baris judul yang ikut tersalin dari Excel ("Nama, Kelas, NIS") dilewati, jangan jadi akun.
      if (baris.length && /^nama\b.*\bkelas\b.*\bnis\b/i.test(baris[0])) baris.shift();
      if (!baris.length) { err.textContent = "Tempel daftar siswa dulu."; return; }
      if (baris.length > 100) { err.textContent = `Ada ${baris.length} baris. Maksimal 100 sekali impor; bagi menjadi beberapa kali.`; return; }
      const sandiSama = $("#sandi-sama").value;
      if (mode === "sama" && sandiSama.length < 6) { err.textContent = "Kata sandi minimal 6 karakter."; return $("#sandi-sama").focus(); }
      const salah = [];
      const daftar = baris.map((b, i) => {
        const [nama, kelas, nis] = b.split(b.includes("\t") ? "\t" : /;|,/).map((x) => (x || "").trim());
        if (!nama || !kelas || !nis) salah.push(`baris ${i + 1} belum lengkap`);
        else if (mode === "nis" && nis.length < 6) salah.push(`baris ${i + 1}: NIS kurang dari 6 karakter, pakai "Satu untuk semua"`);
        return { nama, kelas, nis, password: mode === "nis" ? nis : sandiSama };
      });
      if (salah.length) { err.textContent = salah.slice(0, 4).join("; ") + (salah.length > 4 ? "; …" : "") + "."; return; }
      const tombol = ev.target.querySelector('button[type="submit"]');
      sibuk(tombol, true, `Membuat ${daftar.length} akun…`);
      try {
        const r = await api.buatBanyakSiswa(daftar);
        $("#hasil-impor").innerHTML = `<section class="card" role="status"><h2>Hasil impor</h2>
          <div><b style="color:var(--hijau)">${r.berhasil} akun dibuat</b>${r.gagal.length ? `, <b style="color:var(--merah)">${r.gagal.length} gagal</b>` : ""}.</div>
          ${r.gagal.map((g) => `<div class="small">Baris ${g.baris}${g.nis ? " (NIS " + esc(g.nis) + ")" : ""}: ${esc(g.alasan)}</div>`).join("")}
          <a class="btn btn-garis" href="#/pengguna">Lihat daftar pengguna</a></section>`;
        if (!r.gagal.length) ev.target.reset();
        toast(`${r.berhasil} akun siswa dibuat`);
      } catch (e) { err.textContent = e.message; }
      finally { sibuk(tombol, false); }
    };
  }

  // ------------------------------------------------------------ naik kelas (admin)
  // Usulan otomatis: X-2 -> XI-2, XI-2 -> XII-2, XII-2 -> LULUS <tahun>.
  function usulKelas(k) {
    const m = /^(XII|XI|X|12|11|10)(?![A-Z0-9])(.*)$/i.exec(String(k).trim());
    if (!m) return "";
    const naik = { X: "XI", XI: "XII", "10": "11", "11": "12" }[m[1].toUpperCase()];
    return naik ? naik + m[2] : "LULUS " + new Date().getFullYear();
  }
  async function halamanNaikKelas() {
    const daftar = await api.saldo();
    const hitung = new Map();
    daftar.forEach((s) => hitung.set(s.kelas, (hitung.get(s.kelas) || 0) + 1));
    const kelas = Array.from(hitung.keys()).sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
    tampil(`<a href="#/kelola" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Kelola</a>
      ${kepala("Naik kelas", "Naik kelas massal", "Ubah kelas semua siswa sekaligus di awal tahun ajaran.")}
      ${kelas.length ? `<form class="card" id="form-naik" novalidate>
        <p class="small muted" style="margin:0">Kelas baru sudah diisi otomatis; periksa dan ubah bila perlu. <b>Kosongkan</b> kelas yang tidak berubah. Siswa kelas XII ditandai <b>LULUS</b>; saldonya tetap ada sampai ditarik. Cadangan data dibuat otomatis sebelum perubahan disimpan.</p>
        <div class="naik-daftar">
          ${kelas.map((k, i) => `<div class="naik-baris"><div class="naik-lama"><b>${esc(k)}</b><small>${hitung.get(k)} siswa</small></div>
            <span class="panah" aria-hidden="true">→</span>
            <input class="input" id="nk${i}" data-kelas="${esc(k)}" value="${esc(usulKelas(k))}" placeholder="Tetap" autocomplete="off" aria-label="Kelas baru untuk ${esc(k)}"></div>`).join("")}
        </div>
        <div class="pesan-error" id="err" role="alert"></div>
        <div id="konf-naik"></div>
        <button class="btn btn-hijau" type="submit" id="tombol-naik">Simpan Kenaikan Kelas</button>
      </form>` : `<div class="kosong">Belum ada siswa.</div>`}`);
    if (!kelas.length) return;
    $$("[data-kelas]").forEach((inp) => inp.oninput = () => { $("#konf-naik").innerHTML = ""; $("#tombol-naik").hidden = false; $("#err").textContent = ""; });
    $("#form-naik").onsubmit = (ev) => {
      ev.preventDefault();
      const err = $("#err"); err.textContent = "";
      const peta = {}; let jumlah = 0; const contoh = [];
      for (const inp of $$("[data-kelas]")) {
        const lama = inp.dataset.kelas, baru = inp.value.trim().toUpperCase();
        if (!baru || baru === lama) continue;
        if (baru.length > 30) { err.textContent = `Kelas baru untuk ${lama} terlalu panjang (maksimal 30 karakter).`; return inp.focus(); }
        peta[lama] = baru; jumlah += hitung.get(lama); if (contoh.length < 3) contoh.push(`${lama} → ${baru}`);
      }
      if (!jumlah) { err.textContent = "Belum ada kelas yang diubah."; return; }
      $("#tombol-naik").hidden = true;
      $("#konf-naik").innerHTML = `<div class="konfirmasi" role="alertdialog" aria-labelledby="judul-naik">
        <b id="judul-naik">Ubah kelas ${jumlah} siswa dari ${Object.keys(peta).length} kelas?</b>
        <div class="small">${esc(contoh.join(", "))}${Object.keys(peta).length > 3 ? `, dan ${Object.keys(peta).length - 3} kelas lainnya` : ""}. Semua diubah sekaligus; cadangan data dibuat lebih dulu.</div>
        <div class="grid2"><button type="button" class="btn btn-garis" id="naik-batal">Batal</button>
          <button type="button" class="btn btn-hijau" id="naik-ya">Ya, simpan</button></div></div>`;
      $("#naik-ya").focus();
      $("#naik-batal").onclick = () => { $("#konf-naik").innerHTML = ""; $("#tombol-naik").hidden = false; };
      $("#naik-ya").onclick = async (e) => {
        sibuk(e.target, true, "Menyimpan…"); $("#naik-batal").disabled = true;
        try {
          const n = await api.naikKelas(peta);
          kilat = `Kelas ${n} siswa diperbarui. Cadangan sebelum perubahan tersimpan di menu Cadangan data.`;
          pindah("#/kelola");
        } catch (x) { err.textContent = x.message; $("#konf-naik").innerHTML = ""; $("#tombol-naik").hidden = false; }
      };
    };
  }

  // ------------------------------------------------------------ cadangan (admin)
  const NAMA_CADANGAN = { mingguan: "Cadangan mingguan", manual: "Cadangan manual", "naik-kelas": "Sebelum naik kelas", "hapus-siswa": "Siswa dihapus" };
  const tglJam = (d) => new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  async function halamanCadangan() {
    const daftar = await api.daftarCadangan();
    const penuh = daftar.filter((c) => c.jenis !== "hapus-siswa"), siswa = daftar.filter((c) => c.jenis === "hapus-siswa");
    const ringkas = (c) => { const r = c.ringkas || {}; return `${fmtAngka(r.siswa)} siswa · ${fmtAngka(r.setoran)} setoran · ${fmtAngka(r.penarikan)} penarikan`; };
    const now = new Date(), terakhir = penuh[0], hari = terakhir ? Math.floor((now - new Date(terakhir.dibuat_pada)) / 864e5) : null;
    const senin = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((8 - now.getDay()) % 7 || 7));
    const aman = hari !== null && hari <= 8;
    const LENCANA_CADANGAN = {
      mingguan: ["#1F6B4A", "#E3F1E8", '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 15l2 2 4-4"/>'],
      manual: ["#2F6FB0", "#E3EEF9", IKON.cadangan],
      "naik-kelas": ["#9A6A00", "#FFF1D6", IKON.naik]
    };
    const lencanaCadangan = (j) => { const [w, l, ikon] = LENCANA_CADANGAN[j] || LENCANA_CADANGAN.manual; return `<span class="lencana" style="--w:${w};--l:${l}">${SVG(ikon)}</span>`; };
    tampil(`<a href="#/kelola" class="btn-teks" style="align-self:flex-start;display:flex;align-items:center">‹ Kelola</a>
      ${kepala("Cadangan data", "Cadangan & pemulihan", "Salinan otomatis setiap Senin dini hari.")}
      ${ambilKilat()}
      <section class="card status-cadangan ${aman ? "aman" : "perlu"}">
        <div class="status-atas"><span class="lencana">${SVG(aman ? '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>' : '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16.5v.5"/>')}</span>
          <div><b>${terakhir ? (hari === 0 ? "Dicadangkan hari ini" : `Cadangan terakhir ${hari} hari lalu`) : "Belum ada cadangan"}</b>
            <small>${terakhir ? esc(tglJam(terakhir.dibuat_pada)) + " · " : ""}otomatis berikutnya ${esc(senin.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" }))} dini hari</small></div></div>
        <p class="small muted" style="margin:0">Cadangan menyimpan salinan seluruh siswa, setoran, dan penarikan di database. Unduh sebagai Excel untuk disimpan di komputer sekolah. Disimpan 4 cadangan mingguan dan 5 cadangan manual terakhir.</p>
        <button class="btn btn-hijau" id="buat-cadangan" type="button">Buat Cadangan Sekarang</button></section>
      <section class="list" aria-label="Cadangan lengkap"><h2>Cadangan lengkap</h2>
        ${penuh.length ? penuh.map((c) => `<div class="row">${lencanaCadangan(c.jenis)}<div class="kiri"><div class="nama">${esc(NAMA_CADANGAN[c.jenis] || c.jenis)}</div>
          <div class="ket">${esc(tglJam(c.dibuat_pada))} · ${esc(ringkas(c))}</div></div>
          <button type="button" class="btn-kecil" data-unduh-cadangan="${c.id}" aria-label="Unduh Excel ${esc(NAMA_CADANGAN[c.jenis] || c.jenis)} ${esc(tglJam(c.dibuat_pada))}">${IKON_UNDUH} Excel</button></div>`).join("")
          : `<div class="kosong">Belum ada cadangan. Cadangan otomatis pertama dibuat Senin dini hari, atau ketuk Buat Cadangan Sekarang.</div>`}
      </section>
      <section class="list" aria-label="Siswa yang dihapus"><h2>Siswa yang dihapus</h2>
        <p class="small muted" style="margin:0 0 4px">Data siswa yang akunnya dihapus disimpan di sini dan bisa dipulihkan beserta seluruh riwayatnya.</p>
        ${siswa.length ? siswa.map((c) => `<div class="row baris-cadangan${c.dipulihkan_pada ? " pulih" : ""}">${lencanaSiswa((c.keterangan || "Siswa").split(" · ")[0])}<div class="kiri"><div class="nama">${esc(c.keterangan || "Siswa")}</div>
          <div class="ket">Dihapus ${esc(tglJam(c.dibuat_pada))} · ${fmtAngka((c.ringkas || {}).setoran)} setoran · saldo ${esc(rupiah((c.ringkas || {}).saldo))}</div></div>
          <div class="aksi-cadangan">
            <button type="button" class="btn-kecil" data-unduh-cadangan="${c.id}" aria-label="Unduh Excel data ${esc(c.keterangan || "siswa")}">${IKON_UNDUH} Excel</button>
            ${c.dipulihkan_pada ? `<span class="tanda-pulih">Sudah dipulihkan</span>`
              : `<button type="button" class="btn-kecil hijau" data-pulihkan="${c.id}" data-nama="${esc(c.keterangan || "siswa ini")}">Pulihkan</button>`}
          </div></div>`).join("")
          : `<div class="kosong">Belum ada siswa yang dihapus.</div>`}
      </section>`);
    $("#buat-cadangan").onclick = async (e) => {
      const tombol = e.currentTarget;
      sibuk(tombol, true, "Membuat cadangan…");
      try { await api.buatCadangan(); kilat = "Cadangan dibuat. Unduh Excel-nya untuk disimpan di komputer sekolah."; route(); }
      catch (x) { toast(x.message, true); sibuk(tombol, false); }
    };
    $$("[data-unduh-cadangan]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try {
        const [c, jenis] = await Promise.all([api.isiCadangan(Number(b.dataset.unduhCadangan)), api.jenis(), window.Laporan.siapkan()]);
        const w = new Date(c.dibuat_pada), dua = (n) => String(n).padStart(2, "0");
        const nama = `Cadangan-Bank-Sampah-${w.getFullYear()}-${dua(w.getMonth() + 1)}-${dua(w.getDate())}-${dua(w.getHours())}${dua(w.getMinutes())}${c.jenis === "hapus-siswa" ? "-" + namaFile((c.keterangan || "siswa").split(" · ")[0]) : ""}.xlsx`;
        window.Laporan.unduh(window.Laporan.excelCadangan(c, CFG, jenis), nama);
        toast("Cadangan diunduh");
      } catch (x) { toast("Gagal mengunduh cadangan: " + x.message, true); }
      finally { b.disabled = false; }
    });
    $$("[data-pulihkan]").forEach((b) => b.onclick = () => {
      $$(".konfirmasi.konf-pulih").forEach((x) => x.remove());
      const k = document.createElement("div");
      k.className = "konfirmasi konf-pulih"; k.setAttribute("role", "alertdialog");
      k.innerHTML = `<b>Pulihkan data ${esc(b.dataset.nama)}?</b>
        <div class="small">Siswa, riwayat setoran, penarikan, dan saldonya kembali seperti sebelum dihapus. Akun login tidak ikut pulih: setelah ini buat akun dengan NIS yang sama di menu Kelola pengguna.</div>
        <div class="grid2"><button type="button" class="btn btn-garis" data-k="tidak">Batal</button>
          <button type="button" class="btn btn-hijau" data-k="ya">Ya, pulihkan</button></div>`;
      b.closest(".row").after(k);
      k.querySelector('[data-k="tidak"]').focus();
      k.querySelector('[data-k="tidak"]').onclick = () => k.remove();
      k.querySelector('[data-k="ya"]').onclick = async (e) => {
        sibuk(e.target, true, "Memulihkan…"); k.querySelector('[data-k="tidak"]').disabled = true;
        try {
          const r = await api.pulihkanSiswa(Number(b.dataset.pulihkan));
          kilat = `Data ${r.nama} dipulihkan (${r.setoran} setoran, ${r.penarikan} penarikan). Buat akun dengan NIS ${r.nis} agar siswa bisa masuk lagi.`;
          route();
        } catch (x) { toast(x.message, true); k.remove(); }
      };
    });
  }

  // ------------------------------------------------------------ kelola / akun
  async function halamanKelola() {
    const admin = pengguna.peran === "admin";
    const jenis = await api.jenis(admin);
    const tautan = (h, ikon, nama, ket) => `<a class="row tautan" href="${h}"><svg viewBox="0 0 24 24" aria-hidden="true">${ikon}</svg><span class="kiri"><span class="nama">${nama}</span>
        <span class="ket">${ket}</span></span><span class="kanan" aria-hidden="true">›</span></a>`;
    tampil(`${kepala(admin ? "Kelola" : "Akun", admin ? "Pengaturan bank sampah" : "Akun saya")}
      ${ambilKilat()}
      <section class="card profil">${lencanaSiswa(pengguna.nama)}<div><b>${esc(pengguna.nama)}</b>
        <span class="peran ${esc(pengguna.peran)}">${esc(NAMA_PERAN[pengguna.peran])}</span></div></section>
      ${admin ? `<div class="list">
        ${tautan("#/pengguna", IKON.kelola, "Kelola pengguna", "Tambah, ubah, hapus akun admin, petugas, dan siswa")}
        ${tautan("#/naik-kelas", IKON.naik, "Naik kelas", "Ubah kelas semua siswa sekaligus di awal tahun ajaran")}
        ${tautan("#/cadangan", IKON.cadangan, "Cadangan data", "Salinan otomatis mingguan dan pulihkan siswa terhapus")}
        ${tautan("#/kartu", IKON.kartu, "Kartu QR siswa", "Cetak kartu untuk dipindai saat menyetor")}
      </div>` : ""}
      <form class="card" id="form-harga" novalidate>
        <h2>${admin ? "Jenis &amp; harga sampah" : "Harga sampah per kg"}</h2>
        <p class="small muted" style="margin:0">${admin ? "Harga baru hanya berlaku untuk setoran berikutnya. Jenis yang tidak dicentang <b>Dipakai</b> tidak muncul di menu Setor; riwayat dan laporannya tetap ada." : "Hanya admin yang bisa mengubah harga."}</p>
        ${admin ? jenis.map((j) => `<div class="jenis-baris${j.aktif ? "" : " nonaktif"}" data-baris="${j.id}">${lencanaJenis(j.nama)}
          <div class="jenis-isi"><label for="h${j.id}"><b>${esc(j.nama)}</b><small data-status>${j.aktif ? "Dipakai" : "Tidak dipakai"}</small></label>
            <div class="input-rp"><span>Rp</span><input class="input" id="h${j.id}" data-harga="${j.id}" inputmode="numeric" value="${Number(j.harga_per_kg).toLocaleString("id-ID")}" aria-label="Harga ${esc(j.nama)} per kg"><span>/kg</span></div></div>
          <label class="saklar" title="Dipakai di menu Setor"><input type="checkbox" role="switch" data-aktif="${j.id}"${j.aktif ? " checked" : ""} aria-label="${esc(j.nama)} dipakai"><i aria-hidden="true"></i></label></div>`).join("")
          : `<div class="daftar-harga">${jenis.map((j) => `<div>${lencanaJenis(j.nama)}<span>${esc(j.nama)}</span><b>${esc(rupiah(j.harga_per_kg))}<small>/kg</small></b></div>`).join("")}</div>`}
        ${admin ? `<button class="btn btn-hijau" type="submit" id="simpan-jenis" disabled>Tidak ada perubahan</button>` : ""}
      </form>
      ${admin ? `<form class="card" id="form-jenis" novalidate><h2>Tambah jenis sampah</h2>
        <div class="grid2"><div class="field"><label for="j-nama">Nama jenis</label>
            <div class="dengan-ikon"><span id="pratinjau">${lencanaJenis("")}</span><input class="input" id="j-nama" maxlength="30" placeholder="Misal: Botol kaca" autocomplete="off"></div></div>
          <div class="field"><label for="j-harga">Harga (Rp/kg)</label>
            <input class="input" id="j-harga" data-harga-baru inputmode="numeric" placeholder="0" autocomplete="off"></div></div>
        <div class="pesan-error" id="err-jenis" role="alert"></div>
        <button class="btn btn-garis" type="submit">Tambah Jenis</button></form>` : ""}
      ${formSandi()}
      ${api.mode === "demo" ? `<button class="btn btn-bahaya" id="reset" type="button">Kembalikan data contoh</button>` : ""}`);

    $$("[data-harga],[data-harga-baru]").forEach((inp) => inp.oninput = () => {
      const v = rupiahInput(inp.value); inp.value = isFinite(v) ? v.toLocaleString("id-ID") : "";
    });
    const HARGA_MAKS = 10000000;
    // Tombol Simpan menghitung perubahan yang belum disimpan.
    function cekUbah() {
      let n = 0;
      for (const j of jenis) {
        const baris = $(`[data-baris="${j.id}"]`), aktif = $(`[data-aktif="${j.id}"]`).checked;
        const beda = rupiahInput($(`[data-harga="${j.id}"]`).value) !== j.harga_per_kg || aktif !== j.aktif;
        baris.classList.toggle("nonaktif", !aktif); baris.classList.toggle("berubah", beda);
        $("[data-status]", baris).textContent = aktif ? "Dipakai" : "Tidak dipakai";
        n += beda;
      }
      const t = $("#simpan-jenis");
      t.disabled = !n; t.textContent = n ? `Simpan ${n} perubahan` : "Tidak ada perubahan";
    }
    if (admin) {
      $("#form-harga").addEventListener("input", cekUbah);
      $("#form-harga").addEventListener("change", cekUbah);
      $("#j-nama").addEventListener("input", (e) => { $("#pratinjau").innerHTML = lencanaJenis(e.target.value.trim()); });
    }
    if (admin) $("#form-harga").onsubmit = async (ev) => {
      ev.preventDefault();
      const ubah = [];
      for (const j of jenis) {
        const h = rupiahInput($(`[data-harga="${j.id}"]`).value), aktif = $(`[data-aktif="${j.id}"]`).checked;
        if (!(h >= 0) || h > HARGA_MAKS) { toast(`Harga ${j.nama} tidak valid (0 sampai ${rupiah(HARGA_MAKS)}).`, true); return; }
        const u = {};
        if (h !== j.harga_per_kg) u.harga_per_kg = h;
        if (aktif !== j.aktif) u.aktif = aktif;
        if (Object.keys(u).length) ubah.push([j, u]);
      }
      if (!$$("[data-aktif]").some((c) => c.checked)) { toast("Minimal satu jenis sampah harus dipakai.", true); return; }
      if (!ubah.length) { toast("Tidak ada perubahan."); return; }
      const tombol = ev.target.querySelector('button[type="submit"]'); sibuk(tombol, true);
      try {
        for (const [j, u] of ubah) { await api.ubahJenis(j.id, u); Object.assign(j, u); }
        kilat = "Jenis dan harga sampah tersimpan."; route();
      } catch (e) { toast(e.message, true); sibuk(tombol, false); }
    };
    if (admin) $("#form-jenis").onsubmit = async (ev) => {
      ev.preventDefault();
      const err = $("#err-jenis"), nama = $("#j-nama").value.trim().replace(/\s+/g, " "), isiHarga = $("#j-harga").value.trim();
      const h = isiHarga ? rupiahInput(isiHarga) : 0;
      err.textContent = "";
      if (!nama) { err.textContent = "Isi nama jenis sampah."; return $("#j-nama").focus(); }
      if (jenis.some((j) => j.nama.toLowerCase() === nama.toLowerCase())) { err.textContent = "Jenis sampah dengan nama itu sudah ada."; return $("#j-nama").focus(); }
      if (!(h >= 0) || h > HARGA_MAKS) { err.textContent = `Harga 0 sampai ${rupiah(HARGA_MAKS)}.`; return $("#j-harga").focus(); }
      const tombol = ev.target.querySelector('button[type="submit"]'); sibuk(tombol, true, "Menambah…");
      try { await api.tambahJenis(nama, h); kilat = `Jenis sampah ${nama} ditambahkan dan langsung muncul di menu Setor.`; route(); }
      catch (e) { err.textContent = e.message; sibuk(tombol, false); }
    };
    pasangFormSandi();
    if ($("#reset")) $("#reset").onclick = () => { api.resetDemo(); pengguna = null; toast("Data contoh dikembalikan"); pindah("#/beranda"); };
  }

  // ------------------------------------------------------------ mulai
  async function mulai() {
    try { api = window.buatApi(); }
    catch (e) { tampil(`<div class="card"><h2>Aplikasi gagal dimulai</h2><p class="muted">${esc(e.message)}</p></div>`); return; }
    if (api.mode === "demo") {
      const b = $("#banner"); b.hidden = false;
      b.textContent = "Mode demo: data contoh, tersimpan di browser ini saja.";
    }
    try { pengguna = await api.sesi(); } catch (e) { pengguna = null; }
    // Sesi tidak berlaku lagi (mis. akun dihapus, keluar di tab lain): kembali ke halaman masuk,
    // jangan tampilkan daftar kosong seolah data hilang.
    $("#keluar-atas").onclick = keluar;
    if (api.saatSesiBerakhir) api.saatSesiBerakhir(() => { if (pengguna) { pengguna = null; try { sessionStorage.clear(); } catch (e) { /* abaikan */ } route(); } });
    window.addEventListener("hashchange", route);
    route();
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  mulai();
})();

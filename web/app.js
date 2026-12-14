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
  const IKON_UNDUH = '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>';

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
    try { if (navigator.vibrate) navigator.vibrate([20, 40, 20]); } catch (e) { /* abaikan */ }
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
    return `<header><div class="eyebrow">${esc(eyebrow)}</div><h1>${utuh(judul)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</header>`;
  }
  function ambilKilat() { const k = kilat; kilat = ""; return k ? `<div class="kilat" role="status">${esc(k)}</div>` : ""; }
  function barisTransaksi(r, tampilNama, bisaBatal) {
    if (r.tipe === "tarik") {
      const judul = tampilNama ? esc(r.nama) : "Penarikan saldo";
      const ket = (tampilNama ? `Kelas ${esc(r.kelas)} · ` : "") + esc(tgl(r.waktu)) + (r.keterangan ? " · " + esc(r.keterangan) : "");
      return `<div class="row"><div class="kiri"><div class="nama">${judul}</div><div class="ket">${ket}</div></div>
        <div class="kanan minus">− ${esc(rupiah(r.nilai))}</div></div>`;
    }
    const judul = tampilNama ? esc(r.nama) : esc(r.jenis);
    const ket = tampilNama ? `Kelas ${esc(r.kelas)} · ${esc(r.jenis)}` : `${esc(tgl(r.waktu))} · +${esc(rupiah(r.nilai))}`;
    const batal = bisaBatal ? `<button type="button" class="btn-batal" data-batal="${esc(String(r.id).replace(/^s/, ""))}"
        data-ket="${esc(`${r.jenis} ${kg(r.berat_kg)} (${rupiah(r.nilai)})${r.nama ? " milik " + r.nama : ""}`)}" data-nilai="${Number(r.nilai) || 0}"
        aria-label="Batalkan setoran ${esc(r.jenis)} ${esc(kg(r.berat_kg))}" title="Batalkan setoran">${IKON_BATAL}</button>` : "";
    return `<div class="row"><div class="kiri"><div class="nama">${judul}</div><div class="ket">${ket}</div></div>
      <div class="kanan${batal ? " dengan-aksi" : ""}"><span>${esc(kg(r.berat_kg))}</span>${batal}</div></div>`;
  }
  // Tombol "Batalkan" pada setoran (khusus admin). Minta konfirmasi dulu.
  function pasangBatal(akar) {
    $$("[data-batal]", akar).forEach((b) => b.onclick = () => {
      $$(".konfirmasi.batal-setor", akar).forEach((x) => x.remove());
      const row = b.closest(".row"), k = document.createElement("div");
      k.className = "konfirmasi bahaya batal-setor"; k.setAttribute("role", "alertdialog");
      k.innerHTML = `<b>Batalkan setoran ${esc(b.dataset.ket)}?</b>
        <div class="small">Setoran dihapus dan saldo siswa berkurang ${esc(rupiah(b.dataset.nilai))}. Pakai ini hanya untuk setoran yang salah input.</div>
        <div class="grid2"><button type="button" class="btn btn-garis" data-k="tidak">Tidak</button>
          <button type="button" class="btn btn-bahaya" data-k="ya">Ya, batalkan</button></div>`;
      row.after(k);
      k.querySelector('[data-k="tidak"]').focus();
      k.querySelector('[data-k="tidak"]').onclick = () => k.remove();
      k.querySelector('[data-k="ya"]').onclick = async (e) => {
        sibuk(e.target, true, "Membatalkan…"); k.querySelector('[data-k="tidak"]').disabled = true;
        try {
          await api.batalSetor(Number(b.dataset.batal));
          kilat = `Setoran ${b.dataset.ket} dibatalkan.`;
          route();
        } catch (x) { toast(x.message, true); k.remove(); }
      };
    });
  }
  const awalBulan = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const awalBulanBerikut = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1);
  function sibuk(tombol, ya, teks) {
    if (!tombol) return;
    if (ya) { tombol.dataset.teks = tombol.textContent; tombol.textContent = teks || "Menyimpan…"; tombol.disabled = true; }
    else { tombol.textContent = tombol.dataset.teks || tombol.textContent; tombol.disabled = false; }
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
    kelola: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 7 0 0 1 14 0v1"/><path d="M16 3.5a4 4 0 0 1 0 9M22 21v-1a7 7 0 0 0-4-6.3"/>'
  };
  function menuUntuk(peran) {
    return peran === "admin"
      ? [["beranda", "Beranda"], ["setor", "Setor"], ["tarik", "Tarik"], ["saldo", "Saldo"], ["rekap", "Rekap"], ["kelola", "Kelola"]]
      : [["beranda", "Beranda"], ["setor", "Setor"], ["saldo", "Saldo"], ["rekap", "Rekap"], ["kelola", "Akun"]];
  }
  function gambarNav(hal) {
    const nav = $("#nav"), m = menuUntuk(pengguna.peran);
    const aktif = hal === "pengguna" ? "kelola" : hal;
    nav.style.gridTemplateColumns = `repeat(${m.length},minmax(0,1fr))`;
    nav.innerHTML = m.map(([k, l]) => `<a href="#/${k}"${k === aktif ? ' aria-current="page"' : ""}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${IKON[k]}</svg>${l}</a>`).join("");
    nav.hidden = false;
  }

  // ------------------------------------------------------------ routing
  async function route() {
    const hash = location.hash.replace(/^#\/?/, "") || "beranda";
    const [hal, param] = hash.split("/");
    if (!pengguna) return halamanMasuk();
    if (!pengguna.peran) return halamanBelumTerdaftar();
    view.innerHTML = KERANGKA;
    try {
      if (pengguna.peran === "siswa") { $("#nav").hidden = true; return await halamanSiswa(); }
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
      else if (hal === "kelola") await halamanKelola();
      else await halamanBeranda();
    } catch (e) { tampilError(e); }
  }

  // ------------------------------------------------------------ login (satu jalur)
  const IKON_MATA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function halamanMasuk() {
    $("#nav").hidden = true;
    tampil(`<section class="sambut">
        <div class="sambut-daun" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <img src="icons/logo-sekolah.png" alt="Logo SMA Muhammadiyah Al-Ghifari" class="logo" width="84" height="84">
        <div class="sambut-program">${esc(CFG.NAMA_PROGRAM || "Tabungan Hijau")}</div>
        <h1>Bank Sampah<br>${utuh(CFG.NAMA_SEKOLAH || "")}</h1>
        <p>Pilah sampahmu, tabung nilainya.</p>
      </section>
      <form class="card kartu-masuk" id="form-masuk" novalidate>
        <h2>Masuk</h2>
        <div class="field"><label for="id-masuk">NIS atau email</label>
          <input class="input" id="id-masuk" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Contoh: 240001 atau nama@sekolah.id"></div>
        <div class="deteksi" id="deteksi" aria-live="polite"></div>
        <div class="field"><label for="sandi">Kata sandi</label>
          <div class="sandi-wrap"><input class="input" id="sandi" type="password" autocomplete="current-password">
            <button type="button" class="intip" id="intip" aria-label="Tampilkan kata sandi" aria-pressed="false">${IKON_MATA}</button></div></div>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-hijau" type="submit">Masuk</button>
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
    tampil(`<div class="login-wrap">${kepala("Akun belum aktif", "Belum terdaftar",
      "Akun " + pengguna.email + " bisa login, tapi belum didaftarkan di aplikasi. Hubungi admin bank sampah.")}
      <button class="btn btn-garis" id="keluar" type="button">Keluar</button></div>`);
    $("#keluar").onclick = keluar;
  }
  async function keluar() { await api.keluar(); pengguna = null; pindah("#/beranda"); }

  function formSandi() {
    return `<form class="card" id="form-sandi" novalidate><h2>Ganti kata sandi</h2>
      <div class="field"><label for="sandi-baru">Kata sandi baru</label>
        <input class="input" id="sandi-baru" type="password" autocomplete="new-password"></div>
      <div class="field"><label for="sandi-ulang">Ulangi kata sandi baru</label>
        <input class="input" id="sandi-ulang" type="password" autocomplete="new-password"></div>
      <div class="pesan-error" id="err-sandi" role="alert"></div>
      <button class="btn btn-garis" type="submit">Simpan Kata Sandi</button></form>`;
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
    tampil(`${kepala(sapaan(), s.nama, "Kelas " + s.kelas + " · NIS " + s.nis)}
      <section class="hero" aria-label="Saldo">
        <div><div class="label">Saldo tabunganmu</div><div class="big">${angkaAnim(s.saldo, "rp")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(s.total_kg, "kg")}</b><span>Sampah disetor</span></div>
          <div class="stat"><b>${angkaAnim(s.total_tarik, "rp")}</b><span>Sudah ditarik</span></div>
        </div>
      </section>
      ${kartuLevel(s.total_kg)}
      <button class="btn btn-garis" id="unduh-buku" type="button">${IKON_UNDUH} Unduh Buku Tabungan (PDF)</button>
      <section class="list" aria-label="Riwayat"><h2>Riwayat</h2>
        ${riwayat.length ? riwayat.map((r) => barisTransaksi(r, false)).join("") : `<div class="kosong">Belum ada setoran. Ayo mulai menabung sampah!</div>`}
      </section>
      <p class="small muted" style="margin:0">Setor sampah dan penarikan saldo dilakukan lewat petugas bank sampah di sekolah.</p>
      ${formSandi()}
      <button class="btn btn-garis" id="keluar" type="button">Keluar</button>`);
    pasangLevel(s.total_kg);
    pasangFormSandi();
    $("#unduh-buku").onclick = () => unduhBuku(s, riwayat);
    $("#keluar").onclick = keluar;
  }

  // ------------------------------------------------------------ beranda
  async function halamanBeranda() {
    const now = new Date();
    const [bulanIni, terbaru] = await Promise.all([api.setoranAntara(awalBulan(now), awalBulanBerikut(now)), api.terbaru(5)]);
    const totalKg = bulanIni.reduce((a, r) => a + r.berat_kg, 0);
    const totalNilai = bulanIni.reduce((a, r) => a + r.nilai, 0);
    const siswaAktif = new Set(bulanIni.map((r) => r.nama + "|" + r.kelas)).size;
    const admin = pengguna.peran === "admin";
    const namaBulan = now.toLocaleDateString("id-ID", { month: "long" });
    tampil(`
      ${kepala(sapaan() + ", " + pengguna.nama, "Bank Sampah " + (CFG.NAMA_SEKOLAH || ""), (CFG.NAMA_PROGRAM || "Tabungan Hijau") + " · " + NAMA_PERAN[pengguna.peran])}
      ${ambilKilat()}
      <section class="hero" aria-label="Ringkasan bulan ini">
        <div><div class="label">Sampah anorganik terkumpul ${esc(namaBulan)}</div><div class="big">${angkaAnim(totalKg, "kg")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(bulanIni.length, "int")}</b><span>Setoran</span></div>
          <div class="stat"><b>${angkaAnim(siswaAktif, "int")}</b><span>Siswa menyetor</span></div>
        </div>
        <div class="label">Nilai tabungan tercipta ${angkaAnim(totalNilai, "rp")}</div>
      </section>
      <div class="grid2">
        <a class="btn btn-utama" href="#/setor">Setor Sampah</a>
        ${admin ? `<a class="btn btn-garis" href="#/tarik">Tarik Saldo</a>` : `<a class="btn btn-garis" href="#/saldo">Lihat Saldo</a>`}
      </div>
      <div class="pintasan">
        <a href="#/rekap"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.rekap}</svg><span><b>Rekap & laporan</b><small>PDF dan Excel</small></span></a>
        ${admin ? `<a href="#/pengguna"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.kelola}</svg><span><b>Kelola pengguna</b><small>Admin, petugas, siswa</small></span></a>`
          : `<a href="#/saldo"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON.saldo}</svg><span><b>Saldo siswa</b><small>Cari dan lihat riwayat</small></span></a>`}
      </div>
      <section class="list" aria-label="Setoran terbaru"><h2>Setoran terbaru</h2>
        ${terbaru.length ? terbaru.map((r) => barisTransaksi(r, true, admin)).join("") : `<div class="kosong">Belum ada setoran. Mulai dari menu Setor.</div>`}
      </section>`);
    if (admin) pasangBatal(view);
  }

  // ------------------------------------------------------------ pilih siswa (dipakai Setor & Tarik)
  function pasangPencarian(input, wadah, daftar, pilih, tampilSaldo) {
    input.oninput = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { wadah.innerHTML = ""; return; }
      const cocok = daftar.filter((s) => cocokSiswa(s, q)).slice(0, 6);
      wadah.innerHTML = cocok.length ? cocok.map((s) => `<button type="button" class="row" data-siswa="${esc(s.siswa_id)}">
          <span class="kiri"><span class="nama">${esc(s.nama)}</span><span class="ket">Kelas ${esc(s.kelas)}${s.nis ? " · NIS " + esc(s.nis) : ""}</span></span>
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
      <form class="card" id="form-setor" novalidate>
        <div class="field">
          <label for="cari-siswa">Nama siswa</label>
          <div id="siswa-terpilih"></div>
          <input class="input" id="cari-siswa" type="search" placeholder="Ketik nama, kelas, atau NIS" autocomplete="off">
          <div class="list" id="hasil-siswa"></div>
        </div>
        <div class="field"><div class="lbl" id="lbl-jenis">Jenis sampah</div>
          <div class="pilihan" role="group" aria-labelledby="lbl-jenis">
            ${jenis.map((j) => `<button type="button" class="pil" data-jenis="${j.id}" aria-pressed="false">
              <b>${esc(j.nama)}</b><span>${j.harga_per_kg ? esc(rupiah(j.harga_per_kg)) + "/kg" : "Harga belum diisi"}</span></button>`).join("")}
          </div></div>
        <div class="field"><label for="berat">Berat (kg)</label>
          <input class="input input-besar" id="berat" inputmode="decimal" placeholder="0,0" autocomplete="off"></div>
        <div class="ringkas"><div><div class="small muted">Perkiraan nilai setoran</div><div class="small muted" id="rumus">Pilih jenis dan isi berat</div></div>
          <div class="nilai" id="nilai">Rp 0</div></div>
        <div class="pesan-error" id="err" role="alert"></div>
        <button class="btn btn-utama" type="submit">Simpan Setoran</button>
      </form>`);

    const cari = $("#cari-siswa");
    function gambarSiswa() {
      $("#siswa-terpilih").innerHTML = pilihSiswa ? `<div class="terpilih"><div><b>${esc(pilihSiswa.nama)}</b>
        <div class="small muted">Kelas ${esc(pilihSiswa.kelas)} · saldo ${esc(rupiah(pilihSiswa.saldo))}</div></div>
        <button type="button" class="btn-teks" id="ganti-siswa">Ganti</button></div>` : "";
      cari.hidden = !!pilihSiswa;
      $("#hasil-siswa").innerHTML = "";
      if (pilihSiswa) $("#ganti-siswa").onclick = () => { pilihSiswa = null; gambarSiswa(); cari.value = ""; cari.focus(); };
    }
    pasangPencarian(cari, $("#hasil-siswa"), daftar, (s) => { pilihSiswa = s; gambarSiswa(); $("#berat").focus(); }, false);
    function hitung() {
      const b = angka($("#berat").value);
      const j = jenis.find((x) => x.id === pilihJenis);
      if (j && b > 0) {
        $("#nilai").textContent = rupiah(Math.round(b * j.harga_per_kg));
        $("#rumus").textContent = `${rupiah(j.harga_per_kg)}/kg × ${kg(b)}`;
      } else { $("#nilai").textContent = "Rp 0"; $("#rumus").textContent = "Pilih jenis dan isi berat"; }
    }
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
      if (!(berat > 0) || berat > 500) { err.textContent = "Isi berat antara 0,1 dan 500 kg."; return $("#berat").focus(); }
      const tombol = ev.target.querySelector('button[type="submit"]');
      sibuk(tombol, true);
      try {
        const hasil = await api.setor({ siswa_id: pilihSiswa.siswa_id, jenis_id: pilihJenis, berat_kg: Math.round(berat * 100) / 100 });
        rayakan(`+${rupiah(hasil.nilai)}`, `${pilihSiswa.nama} · ${kg(berat)} tersimpan`);
        pilihSiswa.saldo += hasil.nilai;
        pilihSiswa = null; gambarSiswa(); cari.value = ""; $("#berat").value = ""; hitung();
      } catch (e) { err.textContent = e.message; }
      finally { sibuk(tombol, false); }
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
        ${terakhir.length ? terakhir.map((r) => barisTransaksi(r, true)).join("") : `<div class="kosong">Belum ada penarikan.</div>`}
      </section>`);

    function render() {
      const isi = $("#isi-tarik");
      if (!pilih) {
        isi.innerHTML = `<div class="card"><div class="field"><label for="cari-tarik">Pilih siswa</label>
          <input class="input" id="cari-tarik" type="search" placeholder="Ketik nama, kelas, atau NIS" autocomplete="off"></div>
          <div class="list" id="hasil-tarik"></div></div>`;
        pasangPencarian($("#cari-tarik"), $("#hasil-tarik"), daftar, (s) => { pilih = s; render(); }, true);
        return;
      }
      const cepat = [5000, 10000, 20000, 50000].filter((v) => v < pilih.saldo);
      isi.innerHTML = `<section class="hero" aria-label="Saldo siswa">
          <div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
            <div><div style="font-size:18px;font-weight:700">${esc(pilih.nama)}</div><div class="label">Kelas ${esc(pilih.kelas)}${pilih.nis ? " · NIS " + esc(pilih.nis) : ""}</div></div>
            <button type="button" class="badge" id="ganti" style="border:none;color:#fff;cursor:pointer;min-height:36px">Ganti siswa</button></div>
          <div><div class="label">Saldo saat ini</div><div class="big">${angkaAnim(pilih.saldo, "rp")}</div></div>
        </section>
        ${pilih.saldo <= 0 ? `<div class="kosong">Saldo siswa ini kosong, belum bisa ditarik.</div>` : `
        <form class="card" id="form-tarik" novalidate>
          <div class="field"><label for="jumlah">Jumlah penarikan (Rp)</label>
            <input class="input input-besar" id="jumlah" inputmode="numeric" placeholder="0" autocomplete="off"></div>
          <div class="chips" role="group" aria-label="Isi cepat">
            ${cepat.map((v) => `<button type="button" class="chip" data-isi="${v}">${esc(rupiah(v))}</button>`).join("")}
            <button type="button" class="chip" data-isi="${pilih.saldo}">Semua saldo</button></div>
          <div class="field"><label for="ket">Keterangan (opsional)</label>
            <input class="input" id="ket" placeholder="Misal: diambil tunai" autocomplete="off"></div>
          <div class="ringkas"><div><div class="small muted">Sisa saldo setelah ditarik</div>
            <div class="small muted" id="rumus-tarik">${esc(rupiah(pilih.saldo))} − Rp 0</div></div>
            <div class="nilai" id="sisa">${esc(rupiah(pilih.saldo))}</div></div>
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
            kilat = `Berhasil menarik ${rupiah(jumlah)}. Saldo ${pilih.nama} sekarang ${rupiah(pilih.saldo - jumlah)}.`;
            rayakan(`−${rupiah(jumlah)}`, `Saldo ${pilih.nama} sekarang ${rupiah(pilih.saldo - jumlah)}`);
            await halamanTarik(pilih.siswa_id);
          } catch (x) { err.textContent = x.message; $("#konfirmasi").innerHTML = ""; $("#tombol-tarik").hidden = false; }
        };
      };
    }
    render();
  }

  // ------------------------------------------------------------ saldo
  async function halamanSaldo() {
    const daftar = await api.saldo();
    const total = daftar.reduce((a, s) => a + s.saldo, 0);
    tampil(`${kepala("Saldo siswa", "Tabungan sampah", daftar.length + " siswa · total saldo " + rupiah(total))}
      <div class="field"><label for="cari">Cari siswa</label>
        <input class="input" id="cari" type="search" placeholder="Nama, kelas, atau NIS" autocomplete="off"></div>
      <div class="list" id="daftar"></div>`);
    function gambar() {
      const q = $("#cari").value.trim().toLowerCase();
      const cocok = daftar.filter((s) => !q || cocokSiswa(s, q));
      $("#daftar").innerHTML = cocok.length ? cocok.map((s) => `<a class="row" href="#/saldo/${encodeURIComponent(s.siswa_id)}">
        <span class="kiri"><span class="nama">${esc(s.nama)}</span><span class="ket">Kelas ${esc(s.kelas)} · ${esc(kg(s.total_kg))}</span></span>
        <span class="kanan">${esc(rupiah(s.saldo))}</span></a>`).join("")
        : `<div class="kosong">${daftar.length ? "Tidak ada yang cocok." : "Belum ada siswa. Admin bisa menambahkan di menu Kelola > Pengguna."}</div>`;
    }
    $("#cari").oninput = gambar; gambar();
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
          <div><div style="font-size:18px;font-weight:700">${esc(s.nama)}</div><div class="label">Kelas ${esc(s.kelas)}${s.nis ? " · NIS " + esc(s.nis) : ""}</div></div>
          <span class="badge">${esc(lv.nama)}</span></div>
        <div><div class="label">Saldo tabungan</div><div class="big">${angkaAnim(s.saldo, "rp")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(s.total_kg, "kg")}</b><span>Sampah disetor</span></div>
          <div class="stat"><b>${angkaAnim(s.total_tarik, "rp")}</b><span>Sudah ditarik</span></div>
        </div>
      </section>
      <div class="${admin ? "grid2" : ""}">
        <a class="btn btn-utama" href="#/setor/${encodeURIComponent(s.siswa_id)}">Setor</a>
        ${admin ? `<a class="btn btn-garis" href="#/tarik/${encodeURIComponent(s.siswa_id)}">Tarik Saldo</a>` : ""}
      </div>
      <button class="btn btn-garis" id="unduh-buku" type="button">${IKON_UNDUH} Unduh Buku Tabungan (PDF)</button>
      <section class="list"><h2>Riwayat</h2>
        ${riwayat.length ? riwayat.map((r) => barisTransaksi(r, false, admin)).join("") : `<div class="kosong">Belum ada transaksi.</div>`}
      </section>`);
    $("#unduh-buku").onclick = () => unduhBuku(s, riwayat);
    if (admin) pasangBatal(view);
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

  async function halamanRekap() {
    const now = new Date();
    const nilaiBulan = sessionGet("bulanRekap") || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const [th, bl] = nilaiBulan.split("-").map(Number);
    const dari = new Date(th, bl - 1, 1), sampai = new Date(th, bl, 1);
    const [setoran, penarikan, saldo] = await Promise.all([api.setoranAntara(dari, sampai), api.penarikanAntara(dari, sampai), api.saldo()]);
    const lap = window.Laporan.susun({ setoran, penarikan, saldo, dari, sampai, cfg: CFG });
    const r = lap.ringkas;
    const maksMinggu = Math.max(...lap.mingguan.map((m) => m.kg), 0.001);
    const mgSibuk = lap.mingguan.reduce((a, m, i) => (m.kg > lap.mingguan[a].kg ? i : a), 0);
    const maksKelas = lap.perKelas.length ? lap.perKelas[0].kg : 1;
    const bisaMaju = sampai <= awalBulan(now);

    tampil(`${kepala("Rekap & laporan", "Dampak " + lap.periode, CFG.NAMA_SEKOLAH)}
      <div class="pilih-bulan">
        <button type="button" class="btn-ikon" id="bulan-mundur" aria-label="Bulan sebelumnya">‹</button>
        <label class="input bulan-label" for="bulan"><span>${esc(lap.periode)}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
          <input id="bulan" type="month" value="${esc(nilaiBulan)}" aria-label="Pilih bulan"></label>
        <button type="button" class="btn-ikon" id="bulan-maju" aria-label="Bulan berikutnya" ${bisaMaju ? "" : "disabled"}>›</button>
      </div>
      <section class="hero" aria-label="Ringkasan">
        <div><div class="label">Total sampah anorganik</div><div class="big">${angkaAnim(r.totalKg, "kg")}</div></div>
        <div class="stats">
          <div class="stat"><b>${angkaAnim(r.jumlahSetor, "int")}</b><span>Setoran</span></div>
          <div class="stat"><b>${angkaAnim(r.siswaTerlibat, "int")}</b><span>Siswa terlibat</span></div>
          <div class="stat"><b>${angkaAnim(r.totalNilai, "rp")}</b><span>Nilai tabungan</span></div>
          <div class="stat"><b>${angkaAnim(r.totalTarik, "rp")}</b><span>Ditarik</span></div>
        </div>
      </section>
      <section class="card"><h2>Unduh laporan ${esc(lap.periode)}</h2>
        <p class="small muted" style="margin:0">Untuk arsip sekolah dan laporan hibah. Berisi ringkasan, diagram, rincian setoran, penarikan, dan saldo seluruh siswa.</p>
        <div class="unduh-grid">
          <button type="button" class="unduh utama" data-unduh="pdf">${IKON_BERKAS.pdf}<span><b>PDF</b><small>Dengan diagram, siap cetak</small></span></button>
          <button type="button" class="unduh" data-unduh="xlsx">${IKON_BERKAS.xlsx}<span><b>Excel</b><small>4 lembar, siap diolah &amp; dicetak</small></span></button>
        </div></section>
      ${setoran.length ? `
      <section class="card"><h2>Per minggu</h2><p class="small muted" style="margin:0">Ketuk batang untuk melihat rinciannya.</p>
        <div class="kolom-grafik" role="group" aria-label="Berat sampah per minggu">
          ${lap.mingguan.map((m, i) => `<button type="button" class="kolom${i === mgSibuk ? " sibuk" : ""}" data-mg="${i}" aria-pressed="${i === mgSibuk}" aria-label="${esc(m.label + ", " + kg(m.kg))}">
            <span class="angka">${esc((Math.round(m.kg * 10) / 10).toLocaleString("id-ID"))}</span>
            <i style="height:${Math.max(2, Math.round(m.kg / maksMinggu * 100))}%"></i><span class="lbl">${esc(m.pendek)}</span></button>`).join("")}
        </div>
        <div class="detail-mg" id="detail-mg" aria-live="polite"></div></section>
      <section class="card"><h2>Komposisi jenis sampah</h2><p class="small muted" style="margin:0">Ketuk jenis sampah untuk menyorotnya.</p>
        <div class="donat-wrap">${svgDonat(lap)}
          <div class="legenda">${lap.perJenis.map((j, i) => `<button type="button" class="leg" data-j="${i}" aria-pressed="false">
            <i style="background:${j.warna}"></i><span><b>${esc(j.nama)}</b><small>${esc(kg(j.kg))}<br>${esc(rupiah(j.nilai))}</small></span>
            <em>${Math.round(j.porsi * 100)}%</em></button>`).join("")}</div></div></section>
      <section class="card"><h2>Kelas paling aktif</h2>
        ${lap.perKelas.slice(0, 6).map((k, i) => `<div class="bar-item"><div class="atas"><b>Kelas ${esc(k.nama)}</b><span class="muted">${esc(kg(k.kg))} · ${k.siswa} siswa</span></div>
          <div class="bar"><i style="width:${Math.max(3, Math.round(k.kg / maksKelas * 100))}%${i === 0 ? ";background:var(--kuning)" : ""}"></i></div></div>`).join("")}
      </section>
      <section class="card sorotan-kartu"><h2>Sorotan</h2>
        <ul class="sorotan">${lap.sorotan.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>`
      : `<div class="kosong">Belum ada setoran di bulan ini. Laporan tetap bisa diunduh untuk melihat saldo seluruh siswa.</div>`}`);

    const geser = (n) => {
      const d = new Date(th, bl - 1 + n, 1);
      sessionSet("bulanRekap", `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); route();
    };
    $("#bulan-mundur").onclick = () => geser(-1);
    $("#bulan-maju").onclick = () => geser(1);
    $("#bulan").onchange = (e) => { if (e.target.value) { sessionSet("bulanRekap", e.target.value); route(); } };
    $("#bulan").onclick = (e) => { try { e.target.showPicker(); } catch (x) { /* browser lama: biarkan bawaan */ } };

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

    if (!setoran.length) return;
    function pilihMinggu(i) {
      const m = lap.mingguan[i];
      $$("[data-mg]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.mg) === i)));
      $("#detail-mg").innerHTML = `<b>${esc(m.label)}</b> <span class="muted">(${esc(m.rentang)})</span><br>
        ${esc(kg(m.kg))} dari ${m.setoran} setoran · nilai ${esc(rupiah(m.nilai))}`;
    }
    $$("[data-mg]").forEach((b) => b.onclick = () => pilihMinggu(Number(b.dataset.mg)));
    pilihMinggu(mgSibuk);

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
        <a class="btn btn-utama" href="#/pengguna/baru">Tambah Pengguna</a>
        <a class="btn btn-garis" href="#/pengguna/impor">Impor Siswa</a>
      </div>
      <div class="segmen" role="group" aria-label="Saring menurut peran">
        ${["semua", "admin", "petugas", "siswa"].map((f) => `<button type="button" data-f="${f}" aria-pressed="${f === filter}">${f === "semua" ? "Semua" : NAMA_PERAN[f]}</button>`).join("")}
      </div>
      <div class="field"><label for="cari">Cari pengguna</label>
        <input class="input" id="cari" type="search" placeholder="Nama, email, NIS, atau kelas" autocomplete="off"></div>
      <div class="list" id="daftar"></div>`);
    function gambar() {
      const q = $("#cari").value.trim().toLowerCase();
      const cocok = daftar.filter((u) => (filter === "semua" || u.peran === filter) &&
        (!q || [u.nama, u.email, u.siswa && u.siswa.nis, u.siswa && u.siswa.kelas].join(" ").toLowerCase().includes(q)));
      $("#daftar").innerHTML = cocok.length ? cocok.map((u) => `<a class="row" href="#/pengguna/${encodeURIComponent(u.id)}">
          <span class="kiri"><span class="nama">${esc(u.nama)}${u.id === pengguna.id ? " (Anda)" : ""}</span>
            <span class="ket"><span class="peran ${u.peran}">${NAMA_PERAN[u.peran]}</span>
            ${u.peran === "siswa" && u.siswa ? `Kelas ${esc(u.siswa.kelas)} · NIS ${esc(u.siswa.nis)}` : esc(u.email)}</span></span>
          <span class="kanan">Ubah ›</span></a>`).join("")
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
          ? "Akun dan <b>seluruh data siswa ini</b> ikut terhapus permanen: riwayat setoran, penarikan, dan saldonya. Laporan bulan-bulan sebelumnya juga ikut berubah."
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
          : ""}Tindakan ini tidak bisa dibatalkan.</div>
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

  // ------------------------------------------------------------ kelola / akun
  async function halamanKelola() {
    const admin = pengguna.peran === "admin";
    const jenis = await api.jenis();
    tampil(`${kepala(admin ? "Kelola" : "Akun", admin ? "Pengaturan bank sampah" : "Akun saya", pengguna.nama + " · " + NAMA_PERAN[pengguna.peran])}
      ${admin ? `<a class="row" href="#/pengguna"><span class="kiri"><span class="nama">Kelola pengguna</span>
        <span class="ket">Tambah, ubah, hapus akun admin, petugas, dan siswa</span></span><span class="kanan" aria-hidden="true">›</span></a>` : ""}
      <form class="card" id="form-harga" novalidate>
        <h2>Harga sampah per kg</h2>
        <p class="small muted" style="margin:0">${admin ? "Harga baru hanya berlaku untuk setoran berikutnya." : "Hanya admin yang bisa mengubah harga."}</p>
        ${admin ? jenis.map((j) => `<div class="field"><label for="h${j.id}">${esc(j.nama)} (Rp/kg)</label>
          <input class="input" id="h${j.id}" data-harga="${j.id}" inputmode="numeric" value="${Number(j.harga_per_kg).toLocaleString("id-ID")}"></div>`).join("")
          : `<div class="daftar-harga">${jenis.map((j) => `<div><span>${esc(j.nama)}</span><b>${esc(rupiah(j.harga_per_kg))}<small>/kg</small></b></div>`).join("")}</div>`}
        ${admin ? `<button class="btn btn-hijau" type="submit">Simpan Harga</button>` : ""}
      </form>
      ${formSandi()}
      <section class="card"><h2>Keluar</h2>
        <p class="small muted" style="margin:0">${api.mode === "demo" ? "Mode demo: data hanya tersimpan di browser ini." : "Terhubung ke Supabase."}</p>
        <button class="btn btn-garis" id="keluar" type="button">Keluar</button>
        ${api.mode === "demo" ? `<button class="btn btn-bahaya" id="reset" type="button">Kembalikan data contoh</button>` : ""}
      </section>`);

    $$("[data-harga]").forEach((inp) => inp.oninput = () => {
      const v = rupiahInput(inp.value); inp.value = isFinite(v) ? v.toLocaleString("id-ID") : "";
    });
    if (admin) $("#form-harga").onsubmit = async (ev) => {
      ev.preventDefault();
      const tombol = ev.target.querySelector("button"); sibuk(tombol, true);
      try {
        for (const inp of $$("[data-harga]")) {
          const id = Number(inp.dataset.harga), h = rupiahInput(inp.value);
          const lama = jenis.find((j) => j.id === id);
          if (!(h >= 0)) throw new Error("Harga " + lama.nama + " tidak valid.");
          if (h !== lama.harga_per_kg) { await api.ubahHarga(id, h); lama.harga_per_kg = h; }
        }
        toast("Harga tersimpan");
      } catch (e) { toast(e.message, true); }
      finally { sibuk(tombol, false); }
    };
    pasangFormSandi();
    $("#keluar").onclick = keluar;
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
    window.addEventListener("hashchange", route);
    route();
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  mulai();
})();

// ================================================================
// Lapisan data. Dua pilihan dengan fungsi yang sama:
//  - supabaseApi: data asli di Supabase (dipakai kalau config.js diisi)
//  - demoApi:     data contoh di browser (mode demo)
// Bentuk data:
//  sesi:      {id, email, nama, peran:'admin'|'petugas'|'siswa', siswa_id}
//  jenis:     {id, nama, harga_per_kg, aktif}
//  saldo:     {siswa_id, nama, kelas, nis, total_kg, total_nilai, total_tarik, saldo}
//  transaksi: {id, tipe:"setor"|"tarik", waktu, nama, kelas, nis, jenis, berat_kg, nilai, harga_per_kg, keterangan, petugas}
//  pengguna:  {id, nama, peran, email, siswa_id, siswa:{nis, kelas, aktif}}
// ================================================================
(function () {
  "use strict";

  const DOMAIN_BAWAAN = "siswa.banksampah.example";
  const emailSiswa = (nis, domain) => String(nis).trim().toLowerCase() + "@" + (domain || DOMAIN_BAWAAN);

  function terjemahError(msg) {
    msg = String(msg || "Terjadi kesalahan");
    if (/Invalid login credentials/i.test(msg)) return "Email atau kata sandi salah.";
    if (/Email not confirmed/i.test(msg)) return "Akun belum dikonfirmasi. Minta admin memeriksa akun ini.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return "Tidak ada koneksi internet. Coba lagi.";
    if (/rate limit/i.test(msg)) return "Terlalu banyak percobaan masuk. Tunggu beberapa menit.";
    if (/duplicate key.*nis/i.test(msg)) return "NIS sudah dipakai siswa lain.";
    if (/duplicate key.*jenis_sampah/i.test(msg)) return "Jenis sampah dengan nama itu sudah ada.";
    if (/already been registered|already registered|email_exists/i.test(msg)) return "Email atau NIS sudah terdaftar.";
    if (/Password should be at least|weak_password/i.test(msg)) return "Kata sandi minimal 6 karakter.";
    if (/same_password|should be different/i.test(msg)) return "Kata sandi baru harus berbeda dari yang lama.";
    if (/row-level security|permission denied/i.test(msg)) return "Akun ini tidak punya izin untuk tindakan tersebut.";
    if (/JWT expired/i.test(msg)) return "Sesi habis. Silakan masuk lagi.";
    return msg.replace(/^.*?(Saldo tidak cukup|Setoran tidak bisa dibatalkan|Hanya admin)/, "$1");
  }
  const normSaldo = (r) => ({ ...r, total_kg: Number(r.total_kg), total_nilai: Number(r.total_nilai),
    total_tarik: Number(r.total_tarik), saldo: Number(r.saldo) });

  // ---------------------------------------------------------- Supabase
  function supabaseApi(cfg) {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    function ok(res) {
      if (res.error) throw new Error(terjemahError(res.error.message));
      return res.data;
    }
    async function semua(buatQuery) {
      const ukuran = 1000; let hasil = [];
      for (let dari = 0; ; dari += ukuran) {
        const baris = ok(await buatQuery().range(dari, dari + ukuran - 1));
        hasil = hasil.concat(baris);
        if (baris.length < ukuran) return hasil;
      }
    }
    const petaSetor = (r) => ({
      id: "s" + r.id, tipe: "setor", waktu: r.dibuat_pada,
      nama: r.siswa ? r.siswa.nama : "", kelas: r.siswa ? r.siswa.kelas : "", nis: r.siswa ? r.siswa.nis || "" : "",
      jenis: r.jenis_sampah ? r.jenis_sampah.nama : "", berat_kg: Number(r.berat_kg), nilai: Number(r.nilai),
      harga_per_kg: Number(r.harga_per_kg), petugas: r.petugas_nama || ""
    });
    const petaTarik = (r) => ({
      id: "t" + r.id, tipe: "tarik", waktu: r.dibuat_pada, nilai: Number(r.jumlah), keterangan: r.keterangan || "",
      nama: r.siswa ? r.siswa.nama : "", kelas: r.siswa ? r.siswa.kelas : "", nis: r.siswa ? r.siswa.nis || "" : "",
      petugas: r.petugas_nama || ""
    });

    const api = {
      mode: "supabase",
      async sesi() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return null;
        const user = data.session.user;
        const p = ok(await sb.from("pengguna").select("nama,peran,siswa_id").eq("id", user.id).maybeSingle());
        return { id: user.id, email: user.email, nama: p ? p.nama : user.email, peran: p ? p.peran : null, siswa_id: p ? p.siswa_id : null };
      },
      // Satu pintu masuk: ada "@" berarti email admin/petugas, selain itu NIS siswa.
      async masuk(id, sandi) {
        id = String(id || "").trim();
        const email = id.includes("@") ? id.toLowerCase() : emailSiswa(id, cfg.DOMAIN_SISWA);
        const res = await sb.auth.signInWithPassword({ email, password: sandi });
        if (res.error) {
          if (/Invalid login credentials/i.test(res.error.message)) throw new Error((id.includes("@") ? "Email" : "NIS") + " atau kata sandi salah.");
          ok(res);
        }
        return api.sesi();
      },
      async keluar() {
        // Kalau server tidak terjangkau, tetap hapus sesi di perangkat ini
        // supaya akun benar-benar keluar (penting di komputer bersama).
        let gagal = true;
        // scope local: hanya perangkat ini yang keluar; HP/laptop lain dengan akun yang sama tetap masuk.
        try { gagal = !!(await sb.auth.signOut({ scope: "local" })).error; } catch (e) { gagal = true; }
        if (gagal) {
          // signOut tidak menghapus sesi bila jaringan putus: hapus langsung dari penyimpanan browser.
          try { if (typeof sb.auth.stopAutoRefresh === "function") sb.auth.stopAutoRefresh(); } catch (e) { /* abaikan */ }
          try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* abaikan */ }
        }
      },
      async gantiSandi(baru) { ok(await sb.auth.updateUser({ password: baru })); },
      saatSesiBerakhir(cb) { sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") cb(); }); },
      async penarikanAntara(dari, sampai) {
        const d = await semua(() => sb.from("penarikan").select("id,jumlah,keterangan,dibuat_pada,petugas_nama,siswa(nama,kelas,nis)")
          .gte("dibuat_pada", dari.toISOString()).lt("dibuat_pada", sampai.toISOString()).order("dibuat_pada").order("id"));
        return d.map(petaTarik);
      },

      // semua: termasuk jenis yang dinonaktifkan (untuk pengaturan admin).
      async jenis(semua) {
        let q = sb.from("jenis_sampah").select("id,nama,harga_per_kg,aktif").order("id");
        if (!semua) q = q.eq("aktif", true);
        return ok(await q);
      },
      async ubahJenis(id, ubah) {
        const d = ok(await sb.from("jenis_sampah").update(ubah).eq("id", id).select("id"));
        if (!d.length) throw new Error("Hanya admin yang boleh mengubah jenis sampah.");
      },
      async tambahJenis(nama, harga_per_kg) {
        ok(await sb.from("jenis_sampah").insert({ nama, harga_per_kg }));
      },
      async saldo() {
        const rows = await semua(() => sb.from("saldo_siswa").select("*").eq("aktif", true).order("nama").order("siswa_id"));
        return rows.map(normSaldo);
      },
      async saldoSatu(siswa_id) {
        const d = ok(await sb.from("saldo_siswa").select("*").eq("siswa_id", siswa_id).maybeSingle());
        return d ? normSaldo(d) : null;
      },
      async setor({ siswa_id, jenis_id, berat_kg }) {
        const d = ok(await sb.from("setoran").insert({ siswa_id, jenis_id, berat_kg })
          .select("id,nilai,harga_per_kg,dibuat_pada,petugas_nama").single());
        return { id: "s" + d.id, nilai: Number(d.nilai), harga_per_kg: Number(d.harga_per_kg), waktu: d.dibuat_pada, petugas: d.petugas_nama || "" };
      },
      async tarik({ siswa_id, jumlah, keterangan }) {
        ok(await sb.from("penarikan").insert({ siswa_id, jumlah, keterangan: keterangan || null }));
      },
      async batalSetor(id) {
        const d = ok(await sb.from("setoran").delete().eq("id", id).select("id"));
        if (!d.length) throw new Error("Setoran tidak ditemukan, atau hanya admin yang boleh membatalkan setoran.");
      },
      async batalTarik(id) {
        const d = ok(await sb.from("penarikan").delete().eq("id", id).select("id"));
        if (!d.length) throw new Error("Penarikan tidak ditemukan, atau hanya admin yang boleh membatalkan penarikan.");
      },
      async naikKelas(peta) { return Number(ok(await sb.rpc("naik_kelas", { peta }))) || 0; },
      async peringkat(dari, sampai) {
        const d = ok(await sb.rpc("peringkat", { p_dari: dari.toISOString(), p_sampai: sampai.toISOString(), p_batas: 10 }));
        if (!d) return { siswa: [], kelas: [], saya: null, peserta: 0 };
        return { siswa: (d.siswa || []).map((x) => ({ ...x, kg: Number(x.kg) })), kelas: (d.kelas || []).map((x) => ({ ...x, kg: Number(x.kg) })),
          saya: d.saya ? { peringkat: d.saya.peringkat, kg: Number(d.saya.kg) } : null, peserta: d.peserta || 0 };
      },
      async daftarCadangan() {
        return ok(await sb.from("cadangan").select("id,dibuat_pada,jenis,keterangan,ringkas,dipulihkan_pada").order("id", { ascending: false }).limit(300));
      },
      async isiCadangan(id) {
        const d = ok(await sb.from("cadangan").select("id,dibuat_pada,jenis,keterangan,isi").eq("id", id).maybeSingle());
        if (!d) throw new Error("Cadangan tidak ditemukan.");
        return d;
      },
      async buatCadangan() { ok(await sb.rpc("cadangan_sekarang")); },
      async pulihkanSiswa(id) { return ok(await sb.rpc("pulihkan_siswa", { p_id: id })); },
      async riwayat(siswa_id) {
        const [a, b] = await Promise.all([
          sb.from("setoran").select("id,berat_kg,nilai,harga_per_kg,dibuat_pada,petugas_nama,jenis_sampah(nama)")
            .eq("siswa_id", siswa_id).order("dibuat_pada", { ascending: false }).limit(1000),
          sb.from("penarikan").select("id,jumlah,keterangan,dibuat_pada,petugas_nama")
            .eq("siswa_id", siswa_id).order("dibuat_pada", { ascending: false }).limit(1000)
        ]);
        return ok(a).map(petaSetor).concat(ok(b).map(petaTarik))
          .sort((x, y) => new Date(y.waktu) - new Date(x.waktu));
      },
      async terbaru(n) {
        const d = ok(await sb.from("setoran").select("id,berat_kg,nilai,harga_per_kg,dibuat_pada,petugas_nama,siswa(nama,kelas,nis),jenis_sampah(nama)")
          .order("dibuat_pada", { ascending: false }).limit(n));
        return d.map(petaSetor);
      },
      async penarikanTerbaru(n) {
        const d = ok(await sb.from("penarikan").select("id,jumlah,keterangan,dibuat_pada,petugas_nama,siswa(nama,kelas,nis)")
          .order("dibuat_pada", { ascending: false }).limit(n));
        return d.map(petaTarik);
      },
      async setoranAntara(dari, sampai) {
        const d = await semua(() => sb.from("setoran")
          .select("id,berat_kg,nilai,harga_per_kg,dibuat_pada,petugas_nama,siswa(nama,kelas,nis),jenis_sampah(nama)")
          .gte("dibuat_pada", dari.toISOString()).lt("dibuat_pada", sampai.toISOString())
          .order("dibuat_pada").order("id"));
        return d.map(petaSetor);
      },

      // ---- kelola pengguna (lewat Edge Function, khusus admin) ----
      async fungsi(aksi, data) {
        const { data: res, error } = await sb.functions.invoke("kelola-pengguna", { body: { aksi, ...(data || {}) } });
        if (error) {
          let m = error.message || "";
          try { const b = await error.context.json(); if (b && b.error) m = b.error; } catch (e) { /* abaikan */ }
          if (/Failed to send a request|FunctionsFetchError|not found/i.test(m)) {
            m = "Fungsi kelola-pengguna belum terpasang di Supabase. Lihat langkah 5 di panduan.";
          }
          throw new Error(terjemahError(m));
        }
        if (res && res.error) throw new Error(res.error);
        return res;
      },
      async daftarPengguna() { return (await api.fungsi("list")).pengguna; },
      async buatPengguna(d) { return api.fungsi("create", d); },
      async buatBanyakSiswa(siswa) { return api.fungsi("create_many", { siswa }); },
      async ubahPengguna(d) { return api.fungsi("update", d); },
      async hapusPengguna(id) { return api.fungsi("delete", { id }); }
    };
    return api;
  }

  // -------------------------------------------------------------- Demo
  function demoApi() {
    const KUNCI = "bank-sampah-demo-v2", KUNCI_SESI = "bank-sampah-demo-sesi";
    let memori = null, sesiMemori = null;
    function baca() {
      if (memori) return memori;
      try { const s = localStorage.getItem(KUNCI); if (s) memori = JSON.parse(s); } catch (e) { /* abaikan */ }
      if (!memori) { memori = dataContoh(); simpan(); }
      return memori;
    }
    function simpan() { try { localStorage.setItem(KUNCI, JSON.stringify(memori)); } catch (e) { /* abaikan */ } }
    function ambilSesi() { try { return localStorage.getItem(KUNCI_SESI); } catch (e) { return sesiMemori; } }
    function aturSesi(id) {
      sesiMemori = id;
      try { if (id) localStorage.setItem(KUNCI_SESI, id); else localStorage.removeItem(KUNCI_SESI); } catch (e) { /* abaikan */ }
    }

    function dataContoh() {
      const jenis = [
        { id: 1, nama: "Plastik", harga_per_kg: 2000 },
        { id: 2, nama: "Kertas", harga_per_kg: 1500 },
        { id: 3, nama: "Kardus", harga_per_kg: 1800 },
        { id: 4, nama: "Logam", harga_per_kg: 5000 }
      ];
      const nama = [["Aisyah Putri", "X-2"], ["Bima Pratama", "XI-1"], ["Citra Lestari", "X-4"], ["Dimas Saputra", "XI-1"],
        ["Eka Wulandari", "X-2"], ["Fajar Nugroho", "XII-3"], ["Gita Ramadhani", "X-4"], ["Hendra Wijaya", "XII-3"]];
      const siswa = nama.map((n, i) => ({ id: "d" + (i + 1), nama: n[0], kelas: n[1], nis: String(240001 + i), aktif: true }));
      const pengguna = [
        { id: "u-admin", nama: "Bu Sari", peran: "admin", email: "admin@demo.id", sandi: "admin123", siswa_id: null },
        { id: "u-petugas", nama: "Dimas (Petugas)", peran: "petugas", email: "petugas@demo.id", sandi: "petugas123", siswa_id: null }
      ].concat(siswa.map((s) => ({ id: "u-" + s.id, nama: s.nama, peran: "siswa", email: emailSiswa(s.nis), sandi: s.nis, siswa_id: s.id })));
      let benih = 7; const acak = () => (benih = (benih * 16807) % 2147483647) / 2147483647;
      const setoran = []; const sekarang = Date.now(); let id = 1;
      for (let hari = 40; hari >= 0; hari--) {
        const jumlah = Math.floor(acak() * 3);
        for (let k = 0; k < jumlah; k++) {
          const s = siswa[Math.floor(acak() * siswa.length)];
          const j = jenis[Math.floor(acak() * jenis.length)];
          const berat = Math.round((0.5 + acak() * 4) * 10) / 10;
          const w = new Date(sekarang - hari * 864e5); w.setHours(9 + Math.floor(acak() * 5), Math.floor(acak() * 60));
          setoran.push({ id: id++, siswa_id: s.id, jenis_id: j.id, berat_kg: berat, harga_per_kg: j.harga_per_kg,
            nilai: Math.round(berat * j.harga_per_kg), waktu: w.toISOString(), petugas_nama: id % 3 ? "Dimas (Petugas)" : "Bu Sari" });
        }
      }
      return { jenis, siswa, pengguna, setoran, penarikan: [], cadangan: [], idBerikut: id };
    }

    const jeda = (v) => new Promise((r) => setTimeout(() => r(v), 100));
    const salin = (o) => JSON.parse(JSON.stringify(o));
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const bersih = (v) => String(v == null ? "" : v).trim();
    function saya() { const id = ambilSesi(); return id ? baca().pengguna.find((u) => u.id === id) || null : null; }
    function sesiDari(u) { return u ? { id: u.id, email: u.email, nama: u.nama, peran: u.peran, siswa_id: u.siswa_id || null } : null; }
    function wajib(...peran) {
      const u = saya();
      if (!u || !peran.includes(u.peran)) throw new Error("Akun ini tidak punya izin untuk tindakan tersebut.");
      return u;
    }
    function petaSetor(db, r) {
      const s = db.siswa.find((x) => x.id === r.siswa_id) || {};
      const j = db.jenis.find((x) => x.id === r.jenis_id) || {};
      return { id: "s" + r.id, tipe: "setor", waktu: r.waktu, nama: s.nama || "", kelas: s.kelas || "", nis: s.nis || "",
        jenis: j.nama || "", berat_kg: r.berat_kg, nilai: r.nilai, harga_per_kg: r.harga_per_kg, petugas: r.petugas_nama || "" };
    }
    function petaTarik(db, r) {
      const s = db.siswa.find((x) => x.id === r.siswa_id) || {};
      return { id: "t" + r.id, tipe: "tarik", waktu: r.waktu, nilai: r.jumlah, keterangan: r.keterangan || "",
        nama: s.nama || "", kelas: s.kelas || "", nis: s.nis || "", petugas: r.petugas_nama || "" };
    }
    // Cadangan (meniru tabel cadangan di Supabase).
    const SIMPAN_CADANGAN = { mingguan: 4, manual: 5, "naik-kelas": 3, "hapus-siswa": 200 };
    function tambahCadangan(db, jenis, keterangan, isi, ringkas) {
      db.cadangan = db.cadangan || [];
      db.cadangan.push({ id: db.idBerikut++, dibuat_pada: new Date().toISOString(), jenis, keterangan, ringkas, isi, dipulihkan_pada: null });
      const sejenis = db.cadangan.filter((c) => c.jenis === jenis).sort((a, b) => b.id - a.id).slice(SIMPAN_CADANGAN[jenis]).map((c) => c.id);
      db.cadangan = db.cadangan.filter((c) => !sejenis.includes(c.id));
    }
    function cadanganPenuh(db, jenis, keterangan) {
      const isi = salin({ versi: 6, dibuat_pada: new Date().toISOString(), jenis_sampah: db.jenis, siswa: db.siswa,
        pengguna: db.pengguna.map((u) => ({ id: u.id, nama: u.nama, peran: u.peran, siswa_id: u.siswa_id })),
        setoran: db.setoran.map((r) => ({ ...r, dibuat_pada: r.waktu })), penarikan: db.penarikan.map((r) => ({ ...r, dibuat_pada: r.waktu })) });
      tambahCadangan(db, jenis, keterangan, isi, { siswa: isi.siswa.length, setoran: isi.setoran.length, penarikan: isi.penarikan.length });
    }
    function barisSaldo(db, s) {
      const st = db.setoran.filter((r) => r.siswa_id === s.id);
      const tr = db.penarikan.filter((r) => r.siswa_id === s.id);
      const total_nilai = st.reduce((a, r) => a + r.nilai, 0);
      const total_tarik = tr.reduce((a, r) => a + r.jumlah, 0);
      return { siswa_id: s.id, nama: s.nama, kelas: s.kelas, nis: s.nis, aktif: s.aktif,
        total_kg: Math.round(st.reduce((a, r) => a + r.berat_kg, 0) * 100) / 100,
        total_nilai, total_tarik, saldo: total_nilai - total_tarik };
    }
    function buatSatu(db, p) {
      const nama = bersih(p.nama), peran = bersih(p.peran), password = String(p.password || "");
      if (!nama) throw new Error("Nama wajib diisi.");
      if (!["admin", "petugas", "siswa"].includes(peran)) throw new Error("Peran tidak dikenal.");
      if (password.length < 6) throw new Error("Kata sandi minimal 6 karakter.");
      let email, siswa_id = null;
      if (peran === "siswa") {
        const nis = bersih(p.nis), kelas = bersih(p.kelas).toUpperCase();
        if (!nis) throw new Error("NIS wajib diisi untuk akun siswa.");
        if (!/^[A-Za-z0-9._-]+$/.test(nis)) throw new Error("NIS hanya boleh huruf, angka, titik, strip.");
        if (!kelas) throw new Error("Kelas wajib diisi.");
        email = emailSiswa(nis);
        let s = db.siswa.find((x) => x.nis === nis);
        if (s) {
          if (db.pengguna.some((u) => u.siswa_id === s.id)) throw new Error(`NIS ${nis} sudah punya akun.`);
          Object.assign(s, { nama, kelas, aktif: true });
        } else { s = { id: "d" + uid(), nama, kelas, nis, aktif: true }; db.siswa.push(s); }
        siswa_id = s.id;
      } else {
        email = bersih(p.email).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email tidak valid.");
        if (db.pengguna.some((u) => u.email === email)) throw new Error("Email atau NIS sudah terdaftar.");
      }
      db.pengguna.push({ id: "u-" + uid(), nama, peran, email, sandi: password, siswa_id });
    }

    const api = {
      mode: "demo",
      async sesi() { return jeda(sesiDari(saya())); },
      async masuk(id, sandi) {
        id = bersih(id);
        const email = id.includes("@") ? id.toLowerCase() : emailSiswa(id);
        const u = baca().pengguna.find((x) => x.email === email && x.sandi === sandi);
        if (!u) throw new Error((id.includes("@") ? "Email" : "NIS") + " atau kata sandi salah.");
        aturSesi(u.id); return jeda(sesiDari(u));
      },
      async keluar() { aturSesi(null); return jeda(); },
      async penarikanAntara(dari, sampai) {
        const db = baca();
        return jeda(db.penarikan.filter((r) => { const w = new Date(r.waktu); return w >= dari && w < sampai; })
          .sort((x, y) => new Date(x.waktu) - new Date(y.waktu)).map((r) => petaTarik(db, r)));
      },
      async gantiSandi(baru) {
        const u = saya(); if (!u) throw new Error("Sesi habis. Silakan masuk lagi.");
        if (baru.length < 6) throw new Error("Kata sandi minimal 6 karakter.");
        if (baru === u.sandi) throw new Error("Kata sandi baru harus berbeda dari yang lama.");
        u.sandi = baru; simpan(); return jeda();
      },

      async jenis(semua) {
        return jeda(salin(baca().jenis.map((j) => ({ ...j, aktif: j.aktif !== false })).filter((j) => semua || j.aktif)));
      },
      async ubahJenis(id, ubah) {
        wajib("admin"); const j = baca().jenis.find((x) => x.id === id); if (j) Object.assign(j, ubah); simpan(); return jeda();
      },
      async tambahJenis(nama, harga_per_kg) {
        wajib("admin"); const db = baca();
        if (db.jenis.some((j) => j.nama.toLowerCase() === nama.toLowerCase())) throw new Error("Jenis sampah dengan nama itu sudah ada.");
        db.jenis.push({ id: Math.max(0, ...db.jenis.map((j) => j.id)) + 1, nama, harga_per_kg, aktif: true }); simpan(); return jeda();
      },
      async saldo() {
        wajib("admin", "petugas"); const db = baca();
        return jeda(db.siswa.filter((s) => s.aktif).map((s) => barisSaldo(db, s)).sort((a, b) => a.nama.localeCompare(b.nama, "id")));
      },
      async saldoSatu(siswa_id) {
        const u = wajib("admin", "petugas", "siswa");
        if (u.peran === "siswa" && u.siswa_id !== siswa_id) return jeda(null);
        const db = baca(); const s = db.siswa.find((x) => x.id === siswa_id);
        return jeda(s ? barisSaldo(db, s) : null);
      },
      async setor({ siswa_id, jenis_id, berat_kg }) {
        wajib("admin", "petugas");
        const db = baca(); const j = db.jenis.find((x) => x.id === jenis_id);
        if (!j || j.aktif === false) throw new Error("Jenis sampah ini sudah tidak dipakai. Muat ulang halaman Setor.");
        const nilai = Math.round(berat_kg * j.harga_per_kg), r = { id: db.idBerikut++, siswa_id, jenis_id, berat_kg, harga_per_kg: j.harga_per_kg, nilai, waktu: new Date().toISOString(), petugas_nama: saya().nama };
        db.setoran.push(r);
        simpan(); return jeda({ id: "s" + r.id, nilai, harga_per_kg: j.harga_per_kg, waktu: r.waktu, petugas: r.petugas_nama });
      },
      async tarik({ siswa_id, jumlah, keterangan }) {
        wajib("admin");
        const db = baca(); const s = db.siswa.find((x) => x.id === siswa_id);
        const saldo = barisSaldo(db, s).saldo;
        if (jumlah > saldo) throw new Error("Saldo tidak cukup. Saldo saat ini Rp " + saldo.toLocaleString("id-ID"));
        db.penarikan.push({ id: db.idBerikut++, siswa_id, jumlah, keterangan: keterangan || "", waktu: new Date().toISOString(), petugas_nama: saya().nama });
        simpan(); return jeda();
      },
      async batalSetor(id) {
        wajib("admin");
        const db = baca(); const r = db.setoran.find((x) => x.id === id);
        if (!r) throw new Error("Setoran tidak ditemukan.");
        const saldo = barisSaldo(db, db.siswa.find((x) => x.id === r.siswa_id)).saldo;
        if (saldo - r.nilai < 0) throw new Error(`Setoran tidak bisa dibatalkan: saldo siswa tinggal Rp ${saldo.toLocaleString("id-ID")}, sebagian sudah ditarik. Batalkan atau sesuaikan penarikannya dulu.`);
        db.setoran = db.setoran.filter((x) => x.id !== id);
        simpan(); return jeda();
      },
      async batalTarik(id) {
        wajib("admin");
        const db = baca();
        if (!db.penarikan.some((x) => x.id === id)) throw new Error("Penarikan tidak ditemukan.");
        db.penarikan = db.penarikan.filter((x) => x.id !== id);
        simpan(); return jeda();
      },
      async naikKelas(peta) {
        wajib("admin"); const db = baca();
        const baru = (k) => Object.prototype.hasOwnProperty.call(peta, k) && bersih(peta[k]) ? bersih(peta[k]).toUpperCase().slice(0, 30) : null;
        const kena = db.siswa.filter((s) => baru(s.kelas) && baru(s.kelas) !== s.kelas);
        if (kena.length) cadanganPenuh(db, "naik-kelas", "Otomatis sebelum naik kelas");
        kena.forEach((s) => { s.kelas = baru(s.kelas); });
        simpan(); return jeda(kena.length);
      },
      async peringkat(dari, sampai) {
        const u = wajib("admin", "petugas", "siswa"); const db = baca();
        const per = new Map();
        db.setoran.forEach((r) => {
          const w = new Date(r.waktu); if (w < dari || w >= sampai) return;
          const s = db.siswa.find((x) => x.id === r.siswa_id); if (!s || !s.aktif) return;
          const x = per.get(s.id) || { id: s.id, nama: s.nama, kelas: s.kelas, kg: 0 }; x.kg += r.berat_kg; per.set(s.id, x);
        });
        const urut = Array.from(per.values()).map((x) => ({ ...x, kg: Math.round(x.kg * 100) / 100 }))
          .sort((a, b) => b.kg - a.kg || a.nama.localeCompare(b.nama, "id"));
        urut.forEach((x, i) => { x.peringkat = i && urut[i - 1].kg === x.kg ? urut[i - 1].peringkat : i + 1; });
        const kelas = new Map();
        urut.forEach((x) => { const k = kelas.get(x.kelas) || { kelas: x.kelas, kg: 0, siswa: 0 }; k.kg += x.kg; k.siswa++; kelas.set(x.kelas, k); });
        const saya = u.siswa_id ? urut.find((x) => x.id === u.siswa_id) : null;
        return jeda({ siswa: urut.slice(0, 10).map(({ id, ...x }) => ({ ...x, saya: id === u.siswa_id })),
          kelas: Array.from(kelas.values()).map((k) => ({ ...k, kg: Math.round(k.kg * 100) / 100 })).sort((a, b) => b.kg - a.kg).slice(0, 10),
          saya: saya ? { peringkat: saya.peringkat, kg: saya.kg } : null, peserta: urut.length });
      },
      async daftarCadangan() {
        wajib("admin");
        return jeda((baca().cadangan || []).slice().sort((a, b) => b.id - a.id).map(({ isi, ...c }) => salin(c)));
      },
      async isiCadangan(id) {
        wajib("admin"); const c = (baca().cadangan || []).find((x) => x.id === id);
        if (!c) throw new Error("Cadangan tidak ditemukan.");
        return jeda(salin(c));
      },
      async buatCadangan() {
        const u = wajib("admin"); const db = baca();
        cadanganPenuh(db, "manual", "Dibuat oleh " + u.nama); simpan(); return jeda();
      },
      async pulihkanSiswa(id) {
        wajib("admin"); const db = baca();
        const c = (db.cadangan || []).find((x) => x.id === id);
        if (!c || c.jenis !== "hapus-siswa") throw new Error("Cadangan siswa tidak ditemukan.");
        if (c.dipulihkan_pada) throw new Error("Data siswa ini sudah pernah dipulihkan.");
        const s = c.isi.siswa;
        if (db.siswa.some((x) => x.id === s.id)) throw new Error("Data siswa ini sudah ada.");
        if (s.nis && db.siswa.some((x) => x.nis === s.nis)) throw new Error(`NIS ${s.nis} sudah dipakai siswa lain. Ubah NIS siswa tersebut dulu.`);
        db.siswa.push({ ...s, aktif: true });
        c.isi.setoran.forEach((r) => db.setoran.push({ ...r, id: db.idBerikut++ }));
        c.isi.penarikan.forEach((r) => db.penarikan.push({ ...r, id: db.idBerikut++ }));
        c.dipulihkan_pada = new Date().toISOString();
        simpan(); return jeda({ nama: s.nama, nis: s.nis, setoran: c.isi.setoran.length, penarikan: c.isi.penarikan.length });
      },
      async riwayat(siswa_id) {
        const u = wajib("admin", "petugas", "siswa");
        if (u.peran === "siswa" && u.siswa_id !== siswa_id) return jeda([]);
        const db = baca();
        const a = db.setoran.filter((r) => r.siswa_id === siswa_id).map((r) => petaSetor(db, r));
        const b = db.penarikan.filter((r) => r.siswa_id === siswa_id).map((r) => petaTarik(db, r));
        return jeda(a.concat(b).sort((x, y) => new Date(y.waktu) - new Date(x.waktu)));
      },
      async terbaru(n) {
        const db = baca();
        return jeda(db.setoran.slice().sort((x, y) => new Date(y.waktu) - new Date(x.waktu)).slice(0, n).map((r) => petaSetor(db, r)));
      },
      async penarikanTerbaru(n) {
        const db = baca();
        return jeda(db.penarikan.slice().sort((x, y) => new Date(y.waktu) - new Date(x.waktu)).slice(0, n).map((r) => petaTarik(db, r)));
      },
      async setoranAntara(dari, sampai) {
        const db = baca();
        return jeda(db.setoran.filter((r) => { const w = new Date(r.waktu); return w >= dari && w < sampai; })
          .sort((x, y) => new Date(x.waktu) - new Date(y.waktu)).map((r) => petaSetor(db, r)));
      },

      async daftarPengguna() {
        wajib("admin"); const db = baca();
        return jeda(db.pengguna.map((u) => {
          const s = u.siswa_id ? db.siswa.find((x) => x.id === u.siswa_id) : null;
          return { id: u.id, nama: u.nama, peran: u.peran, email: u.email, siswa_id: u.siswa_id,
            siswa: s ? { nis: s.nis, kelas: s.kelas, aktif: s.aktif } : null };
        }).sort((a, b) => a.nama.localeCompare(b.nama, "id")));
      },
      async buatPengguna(d) { wajib("admin"); const db = baca(); buatSatu(db, d); simpan(); return jeda({ pesan: "Akun dibuat." }); },
      async buatBanyakSiswa(daftar) {
        wajib("admin");
        if (daftar.length > 100) throw new Error("Maksimal 100 siswa sekali impor. Bagi menjadi beberapa kali.");
        const db = baca(); let berhasil = 0; const gagal = [];
        daftar.forEach((p, i) => {
          try { buatSatu(db, { ...p, peran: "siswa" }); berhasil++; }
          catch (e) { gagal.push({ baris: i + 1, nis: bersih(p.nis), alasan: e.message }); }
        });
        simpan(); return jeda({ berhasil, gagal });
      },
      async ubahPengguna(d) {
        const admin = wajib("admin"); const db = baca();
        const u = db.pengguna.find((x) => x.id === d.id);
        if (!u) throw new Error("Akun tidak ditemukan.");
        const nama = d.nama !== undefined ? bersih(d.nama) : u.nama;
        if (!nama) throw new Error("Nama wajib diisi.");
        if (d.peran !== undefined && d.peran !== u.peran) {
          if (u.peran === "siswa" || !["admin", "petugas"].includes(d.peran)) throw new Error("Peran siswa tidak bisa diubah menjadi admin/petugas (atau sebaliknya). Buat akun baru.");
          if (u.id === admin.id) throw new Error("Anda tidak bisa mengubah peran akun Anda sendiri.");
        }
        if (d.password) { if (d.password.length < 6) throw new Error("Kata sandi minimal 6 karakter."); }
        if (u.peran === "siswa") {
          const s = db.siswa.find((x) => x.id === u.siswa_id);
          const kelas = d.kelas !== undefined ? bersih(d.kelas).toUpperCase() : s.kelas;
          const nis = d.nis !== undefined ? bersih(d.nis) : s.nis;
          if (!kelas) throw new Error("Kelas wajib diisi.");
          if (!nis || !/^[A-Za-z0-9._-]+$/.test(nis)) throw new Error("NIS tidak valid.");
          if (db.siswa.some((x) => x.nis === nis && x.id !== s.id)) throw new Error("NIS sudah dipakai siswa lain.");
          Object.assign(s, { nama, kelas, nis }); u.email = emailSiswa(nis);
        } else if (d.email !== undefined) {
          const email = bersih(d.email).toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email tidak valid.");
          if (db.pengguna.some((x) => x.email === email && x.id !== u.id)) throw new Error("Email atau NIS sudah terdaftar.");
          u.email = email;
        }
        u.nama = nama;
        if (d.peran !== undefined) u.peran = d.peran;
        if (d.password) u.sandi = d.password;
        simpan(); return jeda({ pesan: "Perubahan disimpan." });
      },
      async hapusPengguna(id) {
        const admin = wajib("admin"); const db = baca();
        if (id === admin.id) throw new Error("Anda tidak bisa menghapus akun Anda sendiri.");
        const u = db.pengguna.find((x) => x.id === id);
        if (!u) throw new Error("Akun tidak ditemukan.");
        db.pengguna = db.pengguna.filter((x) => x.id !== id);
        let pesan = "Akun dihapus.";
        if (u.siswa_id) {
          const s = db.siswa.find((x) => x.id === u.siswa_id);
          if (s) {
            const isi = salin({ versi: 6, siswa: s, pengguna: [{ id: u.id, nama: u.nama, peran: u.peran }],
              setoran: db.setoran.filter((r) => r.siswa_id === s.id), penarikan: db.penarikan.filter((r) => r.siswa_id === s.id) });
            const b = barisSaldo(db, s);
            tambahCadangan(db, "hapus-siswa", `${s.nama} · ${s.kelas} · NIS ${s.nis || "-"}`, isi,
              { siswa: 1, setoran: isi.setoran.length, penarikan: isi.penarikan.length, saldo: b.saldo });
          }
          const ns = db.setoran.filter((r) => r.siswa_id === u.siswa_id).length, np = db.penarikan.filter((r) => r.siswa_id === u.siswa_id).length;
          db.setoran = db.setoran.filter((r) => r.siswa_id !== u.siswa_id);
          db.penarikan = db.penarikan.filter((r) => r.siswa_id !== u.siswa_id);
          db.siswa = db.siswa.filter((x) => x.id !== u.siswa_id);
          pesan = `Akun dan seluruh data siswa dihapus (${ns} setoran, ${np} penarikan).`;
        }
        simpan(); return jeda({ pesan });
      },
      resetDemo() { memori = dataContoh(); simpan(); aturSesi(null); }
    };
    return api;
  }

  window.buatApi = function () {
    const cfg = window.APP_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      if (!window.supabase) throw new Error("Pustaka Supabase gagal dimuat. Periksa koneksi internet.");
      return supabaseApi(cfg);
    }
    return demoApi();
  };
})();

// =====================================================================
// Supabase Edge Function: kelola-pengguna
// Dipakai menu "Pengguna" di aplikasi. Hanya akun ADMIN yang boleh.
// Aksi: list, create, create_many, update, delete.
//
// Cara pasang (tanpa install apa pun):
//   Supabase Dashboard > Edge Functions > Deploy a new function >
//   Via Editor > beri nama: kelola-pengguna > tempel seluruh file ini >
//   Deploy function.
//
// DOMAIN_SISWA harus SAMA dengan DOMAIN_SISWA di web/config.js.
// Siswa login dengan NIS; di balik layar NIS diubah menjadi
// email "<nis>@<DOMAIN_SISWA>". Email ini tidak pernah dikirimi surat.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const DOMAIN_SISWA = Deno.env.get("DOMAIN_SISWA") ?? "siswa.banksampah.example";
const MAKS_IMPOR = 100;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

class Gagal extends Error {}

function pesan(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? "Terjadi kesalahan");
  if (/already been registered|already registered|email_exists|duplicate key.*users/i.test(m)) return "Email atau NIS sudah terdaftar.";
  if (/duplicate key.*nis/i.test(m)) return "NIS sudah dipakai siswa lain.";
  if (/Password should be at least|weak_password/i.test(m)) return "Kata sandi minimal 6 karakter.";
  if (/invalid.*email|validate email/i.test(m)) return "Format email tidak valid. Untuk siswa, periksa DOMAIN_SISWA.";
  return m;
}

const bersih = (v: unknown) => String(v ?? "").trim();
const emailSiswa = (nis: string) => `${nis.toLowerCase()}@${DOMAIN_SISWA}`;
const emailValid = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Gunakan POST." }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    // ---- Pastikan pemanggil adalah admin ----
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u?.user) return json({ error: "Sesi tidak valid. Silakan masuk lagi." }, 401);
    const saya = u.user.id;
    const { data: profil } = await db.from("pengguna").select("peran").eq("id", saya).maybeSingle();
    if (profil?.peran !== "admin") return json({ error: "Hanya admin yang boleh mengelola pengguna." }, 403);

    const body = await req.json().catch(() => ({}));

    // ---- Tambah satu akun ----
    async function buat(p: Record<string, unknown>) {
      const nama = bersih(p.nama), peran = bersih(p.peran), password = String(p.password ?? "");
      if (!nama) throw new Gagal("Nama wajib diisi.");
      if (!["admin", "petugas", "siswa"].includes(peran)) throw new Gagal("Peran tidak dikenal.");
      if (password.length < 6) throw new Gagal("Kata sandi minimal 6 karakter.");

      let email = "", siswa_id: string | null = null, siswaBaru = false;
      if (peran === "siswa") {
        const nis = bersih(p.nis), kelas = bersih(p.kelas).toUpperCase();
        if (!nis) throw new Gagal("NIS wajib diisi untuk akun siswa.");
        if (!/^[A-Za-z0-9._-]+$/.test(nis)) throw new Gagal("NIS hanya boleh huruf, angka, titik, strip.");
        if (!kelas) throw new Gagal("Kelas wajib diisi.");
        email = emailSiswa(nis);
        const { data: ada } = await db.from("siswa").select("id").eq("nis", nis).maybeSingle();
        if (ada) {
          const { data: punyaAkun } = await db.from("pengguna").select("id").eq("siswa_id", ada.id).maybeSingle();
          if (punyaAkun) throw new Gagal(`NIS ${nis} sudah punya akun.`);
          const { error } = await db.from("siswa").update({ nama, kelas, aktif: true }).eq("id", ada.id);
          if (error) throw error;
          siswa_id = ada.id;
        } else {
          const { data: s, error } = await db.from("siswa").insert({ nama, kelas, nis }).select("id").single();
          if (error) throw error;
          siswa_id = s.id; siswaBaru = true;
        }
      } else {
        email = bersih(p.email).toLowerCase();
        if (!emailValid(email)) throw new Gagal("Email tidak valid.");
      }

      const { data: au, error: ae } = await db.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { nama },
      });
      if (ae || !au?.user) {
        if (siswaBaru && siswa_id) await db.from("siswa").delete().eq("id", siswa_id);
        throw ae ?? new Gagal("Gagal membuat akun.");
      }
      const { error: pe } = await db.from("pengguna").insert({ id: au.user.id, nama, peran, siswa_id });
      if (pe) {
        await db.auth.admin.deleteUser(au.user.id);
        if (siswaBaru && siswa_id) await db.from("siswa").delete().eq("id", siswa_id);
        throw pe;
      }
      return au.user.id;
    }

    switch (body.aksi) {
      case "list": {
        const { data: rows, error } = await db.from("pengguna")
          .select("id,nama,peran,siswa_id,siswa(nis,kelas,aktif)").order("nama");
        if (error) throw error;
        const email = new Map<string, string>();
        for (let page = 1; ; page++) {
          const { data, error: le } = await db.auth.admin.listUsers({ page, perPage: 1000 });
          if (le) throw le;
          data.users.forEach((x) => email.set(x.id, x.email ?? ""));
          if (data.users.length < 1000) break;
        }
        return json({ pengguna: rows.map((r) => ({ ...r, email: email.get(r.id) ?? "" })) });
      }

      case "create": {
        const id = await buat(body);
        return json({ id, pesan: "Akun dibuat." });
      }

      case "create_many": {
        const daftar = Array.isArray(body.siswa) ? body.siswa : [];
        if (!daftar.length) throw new Gagal("Daftar siswa kosong.");
        if (daftar.length > MAKS_IMPOR) throw new Gagal(`Maksimal ${MAKS_IMPOR} siswa sekali impor. Bagi menjadi beberapa kali.`);
        let berhasil = 0;
        const gagal: { baris: number; nis: string; alasan: string }[] = [];
        for (let i = 0; i < daftar.length; i++) {
          try { await buat({ ...daftar[i], peran: "siswa" }); berhasil++; }
          catch (e) { gagal.push({ baris: i + 1, nis: bersih(daftar[i]?.nis), alasan: pesan(e) }); }
        }
        return json({ berhasil, gagal });
      }

      case "update": {
        const id = bersih(body.id);
        const { data: lama, error } = await db.from("pengguna").select("id,nama,peran,siswa_id").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!lama) throw new Gagal("Akun tidak ditemukan.");

        const nama = body.nama !== undefined ? bersih(body.nama) : lama.nama;
        if (!nama) throw new Gagal("Nama wajib diisi.");
        let peran = lama.peran;
        if (body.peran !== undefined && body.peran !== lama.peran) {
          if (lama.peran === "siswa" || !["admin", "petugas"].includes(body.peran)) {
            throw new Gagal("Peran siswa tidak bisa diubah menjadi admin/petugas (atau sebaliknya). Buat akun baru.");
          }
          if (id === saya) throw new Gagal("Anda tidak bisa mengubah peran akun Anda sendiri.");
          peran = body.peran;
        }

        const ubahAuth: Record<string, unknown> = {};
        const password = String(body.password ?? "");
        if (password) {
          if (password.length < 6) throw new Gagal("Kata sandi minimal 6 karakter.");
          ubahAuth.password = password;
        }

        if (lama.peran === "siswa") {
          const ubahSiswa: Record<string, unknown> = { nama };
          if (body.kelas !== undefined) {
            const kelas = bersih(body.kelas).toUpperCase();
            if (!kelas) throw new Gagal("Kelas wajib diisi.");
            ubahSiswa.kelas = kelas;
          }
          if (body.nis !== undefined) {
            const nis = bersih(body.nis);
            if (!nis || !/^[A-Za-z0-9._-]+$/.test(nis)) throw new Gagal("NIS tidak valid.");
            ubahSiswa.nis = nis;
            ubahAuth.email = emailSiswa(nis);
            ubahAuth.email_confirm = true;
          }
          const { error: se } = await db.from("siswa").update(ubahSiswa).eq("id", lama.siswa_id);
          if (se) throw se;
        } else if (body.email !== undefined) {
          const email = bersih(body.email).toLowerCase();
          if (!emailValid(email)) throw new Gagal("Email tidak valid.");
          ubahAuth.email = email;
          ubahAuth.email_confirm = true;
        }

        if (Object.keys(ubahAuth).length) {
          const { error: ae } = await db.auth.admin.updateUserById(id, ubahAuth);
          if (ae) throw ae;
        }
        const { error: pe } = await db.from("pengguna").update({ nama, peran }).eq("id", id);
        if (pe) throw pe;
        return json({ pesan: "Perubahan disimpan." });
      }

      case "delete": {
        const id = bersih(body.id);
        if (id === saya) throw new Gagal("Anda tidak bisa menghapus akun Anda sendiri.");
        const { data: lama, error } = await db.from("pengguna").select("id,peran,siswa_id").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!lama) throw new Gagal("Akun tidak ditemukan.");

        // Siswa yang masih punya saldo tidak boleh dihapus: setelah dihapus ia
        // hilang dari daftar Saldo/Tarik, sehingga uangnya tidak bisa ditarik.
        if (lama.siswa_id) {
          const { data: s, error: se } = await db.from("saldo_siswa").select("saldo").eq("siswa_id", lama.siswa_id).maybeSingle();
          if (se) throw se;
          const saldo = Number(s?.saldo ?? 0);
          if (saldo > 0) {
            throw new Gagal(`Siswa ini masih punya saldo Rp ${saldo.toLocaleString("id-ID")}. Tarik semua saldonya dulu (menu Tarik), baru hapus akunnya.`);
          }
        }

        const { error: de } = await db.auth.admin.deleteUser(id);
        if (de) throw de;

        if (lama.siswa_id) {
          const [{ count: cs }, { count: cp }] = await Promise.all([
            db.from("setoran").select("id", { count: "exact", head: true }).eq("siswa_id", lama.siswa_id),
            db.from("penarikan").select("id", { count: "exact", head: true }).eq("siswa_id", lama.siswa_id),
          ]);
          if ((cs ?? 0) + (cp ?? 0) === 0) {
            await db.from("siswa").delete().eq("id", lama.siswa_id);
            return json({ pesan: "Akun dan data siswa dihapus." });
          }
          await db.from("siswa").update({ aktif: false }).eq("id", lama.siswa_id);
          return json({ pesan: "Akun dihapus. Riwayat setoran tetap disimpan untuk laporan." });
        }
        return json({ pesan: "Akun dihapus." });
      }

      default:
        throw new Gagal("Aksi tidak dikenal.");
    }
  } catch (e) {
    return json({ error: pesan(e) }, 400);
  }
});

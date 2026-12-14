-- =====================================================================
-- HANYA jika Anda sudah menjalankan schema.sql VERSI LAMA (yang punya
-- tabel "petugas"). File ini MENGHAPUS SEMUA DATA bank sampah.
-- Setelah ini, jalankan schema.sql versi baru, lalu admin-pertama.sql.
-- Akun login di Authentication > Users tidak ikut terhapus.
-- =====================================================================

drop view  if exists public.saldo_siswa;
drop table if exists public.penarikan    cascade;
drop table if exists public.setoran      cascade;
drop table if exists public.jenis_sampah cascade;
drop table if exists public.pengguna     cascade;
drop table if exists public.petugas      cascade;
drop table if exists public.siswa        cascade;
drop function if exists public.is_petugas();
drop function if exists public.is_admin();
drop function if exists public.peran_saya();
drop function if exists public.siswa_saya();
drop function if exists public.isi_nilai_setoran();
drop function if exists public.cek_saldo_penarikan();

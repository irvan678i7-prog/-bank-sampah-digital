-- =====================================================================
-- Menjadikan akun pertama sebagai ADMIN. Cukup sekali di awal.
-- Admin berikutnya, petugas, dan siswa dibuat dari menu Pengguna
-- di aplikasi.
--
-- 1. Authentication > Users > Add user > Create new user
--    isi email dan kata sandi guru, centang "Auto Confirm User".
-- 2. Ganti email dan nama di bawah, lalu Run di SQL Editor.
-- =====================================================================

insert into public.pengguna (id, nama, peran)
select id, 'Nama Guru Pendamping', 'admin'
from auth.users
where email = 'email-guru@contoh.sch.id'
on conflict (id) do update set nama = excluded.nama, peran = 'admin', siswa_id = null;

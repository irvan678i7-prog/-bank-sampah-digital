-- =====================================================================
-- Pembaruan database ke versi 5: menghapus akun siswa ikut menghapus
-- seluruh datanya. Untuk database yang SUDAH memakai versi 4. Aman
-- dijalankan ulang; data tidak berubah. (Pemasangan baru: schema.sql.)
-- =====================================================================

-- Menghapus siswa beserta SELURUH datanya (setoran, penarikan, akun)
-- dalam satu transaksi. Hanya dipanggil fungsi kelola-pengguna (service_role).
create or replace function public.hapus_data_siswa(p_siswa uuid) returns json
language plpgsql security definer set search_path = public as $$
declare n_setor integer; n_tarik integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_siswa::text));
  delete from public.penarikan where siswa_id = p_siswa;   -- penarikan dulu, agar pembatalan setoran tidak membuat saldo minus
  get diagnostics n_tarik = row_count;
  delete from public.setoran where siswa_id = p_siswa;
  get diagnostics n_setor = row_count;
  delete from public.pengguna where siswa_id = p_siswa;
  delete from public.siswa where id = p_siswa;
  return json_build_object('setoran', n_setor, 'penarikan', n_tarik);
end $$;

revoke execute on function public.hapus_data_siswa(uuid) from public, anon, authenticated;
grant  execute on function public.hapus_data_siswa(uuid) to service_role;

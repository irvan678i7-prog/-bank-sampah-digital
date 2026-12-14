-- =====================================================================
-- Pembaruan database ke versi 4 (fitur "Batalkan setoran" untuk admin).
-- Untuk database yang SUDAH memakai versi 3. Aman dijalankan ulang;
-- data tidak berubah. (Pemasangan baru cukup memakai schema.sql.)
-- =====================================================================

-- Setoran yang dibatalkan admin tidak boleh membuat saldo siswa minus
-- (misalnya karena nilainya sudah ditarik).
create or replace function public.cek_batal_setoran() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_saldo integer;
begin
  perform pg_advisory_xact_lock(hashtext(old.siswa_id::text));
  select coalesce((select sum(nilai)  from public.setoran   where siswa_id = old.siswa_id), 0)
       - coalesce((select sum(jumlah) from public.penarikan where siswa_id = old.siswa_id), 0)
    into v_saldo;
  if v_saldo - old.nilai < 0 then
    raise exception 'Setoran tidak bisa dibatalkan: saldo siswa tinggal Rp %, sebagian sudah ditarik. Batalkan atau sesuaikan penarikannya dulu.', v_saldo;
  end if;
  return old;
end $$;

drop trigger if exists trg_cek_batal_setoran on public.setoran;
create trigger trg_cek_batal_setoran
  before delete on public.setoran
  for each row execute function public.cek_batal_setoran();

revoke execute on function public.cek_batal_setoran() from public, anon, authenticated;

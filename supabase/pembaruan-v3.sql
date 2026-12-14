-- =====================================================================
-- Pembaruan database ke versi 3. Untuk database yang SUDAH memakai
-- schema.sql versi 2. Aman dijalankan lebih dari sekali; data tidak
-- berubah. (Pemasangan baru cukup memakai schema.sql.)
--   - waktu setoran/penarikan selalu dicatat server
--   - fungsi trigger tidak bisa dipanggil lewat API
--   - aturan baca tabel pengguna lebih efisien
-- =====================================================================

create or replace function public.isi_nilai_setoran() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select harga_per_kg into new.harga_per_kg
  from public.jenis_sampah where id = new.jenis_id;
  new.harga_per_kg := coalesce(new.harga_per_kg, 0);
  new.nilai := round(new.berat_kg * new.harga_per_kg);
  new.petugas_id := auth.uid();
  new.dibuat_pada := now();
  return new;
end $$;

create or replace function public.cek_saldo_penarikan() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_saldo integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.siswa_id::text));
  select coalesce((select sum(nilai)  from public.setoran   where siswa_id = new.siswa_id), 0)
       - coalesce((select sum(jumlah) from public.penarikan where siswa_id = new.siswa_id), 0)
    into v_saldo;
  if new.jumlah > v_saldo then
    raise exception 'Saldo tidak cukup. Saldo saat ini Rp %', v_saldo;
  end if;
  new.petugas_id := auth.uid();
  new.dibuat_pada := now();
  return new;
end $$;

revoke execute on function public.isi_nilai_setoran()   from public, anon, authenticated;
revoke execute on function public.cek_saldo_penarikan() from public, anon, authenticated;

drop policy if exists "pengguna: baca" on public.pengguna;
create policy "pengguna: baca" on public.pengguna for select
  using (id = (select auth.uid()) or public.is_admin());

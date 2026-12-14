-- =====================================================================
-- Bank Sampah Digital Sekolah — skema database Supabase (versi 5)
-- Cara pakai: Supabase Dashboard > SQL Editor > New query >
-- tempel seluruh isi file ini > Run. Cukup dijalankan sekali.
--
-- Peran akun:
--   admin   : guru pendamping. Semua fitur, termasuk tarik saldo,
--             ubah harga, dan kelola pengguna.
--   petugas : siswa petugas. Catat setoran, lihat saldo dan rekap.
--   siswa   : hanya melihat saldo dan riwayatnya sendiri.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tabel ----------------------------------------------------

create table if not exists public.siswa (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null check (length(trim(nama)) > 0),
  kelas       text not null check (length(trim(kelas)) > 0),
  nis         text unique,
  aktif       boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

-- Satu baris untuk setiap akun login. Akun dibuat lewat menu
-- Pengguna di aplikasi (fungsi kelola-pengguna), bukan dari sini.
create table if not exists public.pengguna (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text not null check (length(trim(nama)) > 0),
  peran       text not null check (peran in ('admin', 'petugas', 'siswa')),
  siswa_id    uuid unique references public.siswa(id),
  dibuat_pada timestamptz not null default now(),
  constraint siswa_wajib_terhubung check ((peran = 'siswa') = (siswa_id is not null))
);

create table if not exists public.jenis_sampah (
  id           smallserial primary key,
  nama         text not null unique,
  harga_per_kg integer not null default 0 check (harga_per_kg >= 0),
  aktif        boolean not null default true
);

insert into public.jenis_sampah (nama, harga_per_kg) values
  ('Plastik', 0), ('Kertas', 0), ('Kardus', 0), ('Logam', 0)
on conflict (nama) do nothing;

-- Setiap setoran menyimpan harga saat itu, jadi saldo lama tidak
-- berubah kalau harga diubah di kemudian hari.
create table if not exists public.setoran (
  id           bigserial primary key,
  siswa_id     uuid not null references public.siswa(id),
  jenis_id     smallint not null references public.jenis_sampah(id),
  berat_kg     numeric(8,2) not null check (berat_kg > 0 and berat_kg <= 500),
  harga_per_kg integer not null default 0,
  nilai        integer not null default 0,
  petugas_id   uuid references public.pengguna(id) on delete set null,
  dibuat_pada  timestamptz not null default now()
);

create table if not exists public.penarikan (
  id          bigserial primary key,
  siswa_id    uuid not null references public.siswa(id),
  jumlah      integer not null check (jumlah > 0),
  keterangan  text,
  petugas_id  uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create index if not exists setoran_siswa_idx   on public.setoran (siswa_id);
create index if not exists setoran_waktu_idx   on public.setoran (dibuat_pada);
create index if not exists penarikan_siswa_idx on public.penarikan (siswa_id);
create index if not exists penarikan_waktu_idx on public.penarikan (dibuat_pada);

-- ---------- Fungsi bantu ---------------------------------------------

create or replace function public.peran_saya() returns text
language sql stable security definer set search_path = public as $$
  select peran from public.pengguna where id = auth.uid();
$$;

create or replace function public.siswa_saya() returns uuid
language sql stable security definer set search_path = public as $$
  select siswa_id from public.pengguna where id = auth.uid();
$$;

create or replace function public.is_petugas() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.peran_saya() in ('admin', 'petugas'), false);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.peran_saya() = 'admin', false);
$$;

-- Harga dan nilai setoran dihitung oleh database, bukan oleh aplikasi,
-- supaya tidak bisa dimanipulasi dari ponsel.
create or replace function public.isi_nilai_setoran() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select harga_per_kg into new.harga_per_kg
  from public.jenis_sampah where id = new.jenis_id;
  new.harga_per_kg := coalesce(new.harga_per_kg, 0);
  new.nilai := round(new.berat_kg * new.harga_per_kg);
  new.petugas_id := auth.uid();
  new.dibuat_pada := now();   -- waktu dicatat server, tidak bisa dimundurkan dari HP
  return new;
end $$;

drop trigger if exists trg_isi_nilai_setoran on public.setoran;
create trigger trg_isi_nilai_setoran
  before insert on public.setoran
  for each row execute function public.isi_nilai_setoran();

-- Penarikan ditolak kalau melebihi saldo. Setelah tersimpan,
-- saldo otomatis berkurang karena saldo = total setoran - total penarikan.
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

drop trigger if exists trg_cek_saldo_penarikan on public.penarikan;
create trigger trg_cek_saldo_penarikan
  before insert on public.penarikan
  for each row execute function public.cek_saldo_penarikan();

-- Fungsi trigger hanya dijalankan oleh trigger, tidak lewat API.
revoke execute on function public.isi_nilai_setoran()   from public, anon, authenticated;
revoke execute on function public.cek_saldo_penarikan() from public, anon, authenticated;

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

-- ---------- View saldo ------------------------------------------------
-- security_invoker: siswa hanya mendapat baris miliknya sendiri.

create or replace view public.saldo_siswa with (security_invoker = true) as
select
  s.id as siswa_id, s.nama, s.kelas, s.nis, s.aktif,
  coalesce(st.total_kg, 0)    as total_kg,
  coalesce(st.total_nilai, 0) as total_nilai,
  coalesce(p.total_tarik, 0)  as total_tarik,
  coalesce(st.total_nilai, 0) - coalesce(p.total_tarik, 0) as saldo,
  st.terakhir_setor
from public.siswa s
left join (
  select siswa_id, sum(berat_kg) as total_kg, sum(nilai) as total_nilai,
         max(dibuat_pada) as terakhir_setor
  from public.setoran group by siswa_id
) st on st.siswa_id = s.id
left join (
  select siswa_id, sum(jumlah) as total_tarik
  from public.penarikan group by siswa_id
) p on p.siswa_id = s.id;

grant select on public.saldo_siswa to authenticated;

-- ---------- Keamanan (Row Level Security) ----------------------------

alter table public.pengguna     enable row level security;
alter table public.siswa        enable row level security;
alter table public.jenis_sampah enable row level security;
alter table public.setoran      enable row level security;
alter table public.penarikan    enable row level security;

-- pengguna: tiap orang melihat akunnya sendiri, admin melihat semua.
-- Tambah/ubah/hapus akun hanya lewat fungsi kelola-pengguna.
drop policy if exists "pengguna: baca" on public.pengguna;
create policy "pengguna: baca" on public.pengguna for select
  using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "siswa: baca"       on public.siswa;
drop policy if exists "siswa: admin ubah" on public.siswa;
create policy "siswa: baca" on public.siswa for select
  using (public.is_petugas() or id = public.siswa_saya());
create policy "siswa: admin ubah" on public.siswa for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "jenis: baca"       on public.jenis_sampah;
drop policy if exists "jenis: admin ubah" on public.jenis_sampah;
create policy "jenis: baca" on public.jenis_sampah for select
  using (public.peran_saya() is not null);
create policy "jenis: admin ubah" on public.jenis_sampah for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "setoran: baca"        on public.setoran;
drop policy if exists "setoran: tambah"      on public.setoran;
drop policy if exists "setoran: admin hapus" on public.setoran;
create policy "setoran: baca" on public.setoran for select
  using (public.is_petugas() or siswa_id = public.siswa_saya());
create policy "setoran: tambah" on public.setoran for insert
  with check (public.is_petugas());
create policy "setoran: admin hapus" on public.setoran for delete
  using (public.is_admin());

-- Tarik saldo hanya oleh admin.
drop policy if exists "penarikan: baca"         on public.penarikan;
drop policy if exists "penarikan: admin tambah" on public.penarikan;
drop policy if exists "penarikan: admin hapus"  on public.penarikan;
create policy "penarikan: baca" on public.penarikan for select
  using (public.is_petugas() or siswa_id = public.siswa_saya());
create policy "penarikan: admin tambah" on public.penarikan for insert
  with check (public.is_admin());
create policy "penarikan: admin hapus" on public.penarikan for delete
  using (public.is_admin());

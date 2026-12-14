-- =====================================================================
-- Pembaruan database ke versi 6. Untuk database yang SUDAH memakai
-- versi 5. Aman dijalankan ulang; data lama tidak berubah selain
-- mengisi nama pencatat untuk transaksi lama.
--   - nama petugas/guru yang mencatat setoran & penarikan
--   - naik kelas massal
--   - papan peringkat
--   - batalkan penarikan (kebijakan sudah ada sejak versi 4)
--   - cadangan data otomatis + pulihkan siswa yang terhapus
-- (Pemasangan baru cukup memakai schema.sql.)
-- =====================================================================

-- Nama akun yang mencatat (disimpan saat transaksi dibuat, tetap ada
-- walau akunnya kelak diganti nama atau dihapus).
alter table public.setoran   add column if not exists petugas_nama text;
alter table public.penarikan add column if not exists petugas_nama text;

create or replace function public.isi_nilai_setoran() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Saat memulihkan cadangan, nilai asli dipertahankan apa adanya.
  if current_setting('bank.pulihkan', true) = 'ya' then return new; end if;
  select harga_per_kg into new.harga_per_kg
  from public.jenis_sampah where id = new.jenis_id;
  new.harga_per_kg := coalesce(new.harga_per_kg, 0);
  new.nilai := round(new.berat_kg * new.harga_per_kg);
  new.petugas_id := auth.uid();
  new.petugas_nama := (select nama from public.pengguna where id = auth.uid());
  new.dibuat_pada := now();   -- waktu dicatat server, tidak bisa dimundurkan dari HP
  return new;
end $$;

create or replace function public.cek_saldo_penarikan() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_saldo integer;
begin
  -- Saat memulihkan cadangan, nilai asli dipertahankan apa adanya.
  if current_setting('bank.pulihkan', true) = 'ya' then return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.siswa_id::text));
  select coalesce((select sum(nilai)  from public.setoran   where siswa_id = new.siswa_id), 0)
       - coalesce((select sum(jumlah) from public.penarikan where siswa_id = new.siswa_id), 0)
    into v_saldo;
  if new.jumlah > v_saldo then
    raise exception 'Saldo tidak cukup. Saldo saat ini Rp %', v_saldo;
  end if;
  new.petugas_id := auth.uid();
  new.petugas_nama := (select nama from public.pengguna where id = auth.uid());
  new.dibuat_pada := now();
  return new;
end $$;

update public.setoran t set petugas_nama = p.nama
  from public.pengguna p where p.id = t.petugas_id and t.petugas_nama is null;
update public.penarikan t set petugas_nama = p.nama
  from public.pengguna p where p.id = t.petugas_id and t.petugas_nama is null;

-- Papan peringkat (semua akun yang login, termasuk siswa). Hanya nama,
-- kelas, dan berat sampah; tanpa NIS dan tanpa saldo.
create or replace function public.peringkat(p_dari timestamptz, p_sampai timestamptz, p_batas integer default 10)
returns json language sql stable security definer set search_path = public as $$
  with per_siswa as (
    select s.id, s.nama, s.kelas, sum(t.berat_kg) as kg
      from public.setoran t join public.siswa s on s.id = t.siswa_id
     where t.dibuat_pada >= p_dari and t.dibuat_pada < p_sampai and s.aktif
     group by s.id, s.nama, s.kelas
  ), urut as (
    select *, rank() over (order by kg desc) as peringkat from per_siswa
  ), per_kelas as (
    select kelas, sum(kg) as kg, count(*) as siswa from per_siswa group by kelas
  )
  select case when public.peran_saya() is null then null else json_build_object(
    'siswa', coalesce((select json_agg(json_build_object('peringkat', x.peringkat, 'nama', x.nama, 'kelas', x.kelas, 'kg', x.kg) order by x.peringkat, x.nama)
                         from (select * from urut order by peringkat, nama limit least(greatest(coalesce(p_batas, 10), 1), 50)) x), '[]'::json),
    'kelas', coalesce((select json_agg(json_build_object('kelas', k.kelas, 'kg', k.kg, 'siswa', k.siswa) order by k.kg desc)
                         from (select * from per_kelas order by kg desc limit 10) k), '[]'::json),
    'saya', (select json_build_object('peringkat', u.peringkat, 'kg', u.kg) from urut u where u.id = public.siswa_saya()),
    'peserta', (select count(*) from urut)
  ) end;
$$;
revoke execute on function public.peringkat(timestamptz, timestamptz, integer) from public, anon;
grant  execute on function public.peringkat(timestamptz, timestamptz, integer) to authenticated;

-- ---------- Cadangan data ------------------------------------------
-- Salinan seluruh data (otomatis tiap minggu, sebelum naik kelas, atau
-- dibuat admin), plus salinan data setiap siswa yang dihapus supaya bisa
-- dipulihkan. Hanya admin yang bisa membaca; isinya ditulis lewat fungsi.
create table if not exists public.cadangan (
  id              bigint generated always as identity primary key,
  dibuat_pada     timestamptz not null default now(),
  jenis           text not null check (jenis in ('mingguan', 'manual', 'naik-kelas', 'hapus-siswa')),
  keterangan      text,
  ringkas         jsonb not null default '{}'::jsonb,
  isi             jsonb not null,
  dipulihkan_pada timestamptz
);
create index if not exists cadangan_jenis_idx on public.cadangan (jenis, id desc);
alter table public.cadangan enable row level security;
drop policy if exists "cadangan: admin baca" on public.cadangan;
create policy "cadangan: admin baca" on public.cadangan for select using ((select public.is_admin()));
revoke all on public.cadangan from anon;
revoke insert, update, delete on public.cadangan from authenticated;

-- Membuat satu cadangan lengkap. Hanya dipanggil fungsi lain / jadwal.
create or replace function public.buat_cadangan(p_jenis text, p_ket text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_isi jsonb; v_simpan integer;
begin
  v_isi := jsonb_build_object(
    'versi', 6, 'dibuat_pada', now(),
    'jenis_sampah', coalesce((select jsonb_agg(to_jsonb(j) order by j.id) from public.jenis_sampah j), '[]'::jsonb),
    'siswa', coalesce((select jsonb_agg(to_jsonb(s) order by s.nama) from public.siswa s), '[]'::jsonb),
    'pengguna', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nama', p.nama, 'peran', p.peran, 'siswa_id', p.siswa_id) order by p.nama) from public.pengguna p), '[]'::jsonb),
    'setoran', coalesce((select jsonb_agg(to_jsonb(t) order by t.dibuat_pada, t.id) from public.setoran t), '[]'::jsonb),
    'penarikan', coalesce((select jsonb_agg(to_jsonb(t) order by t.dibuat_pada, t.id) from public.penarikan t), '[]'::jsonb));
  insert into public.cadangan (jenis, keterangan, isi, ringkas)
  values (p_jenis, p_ket, v_isi, jsonb_build_object(
    'siswa', jsonb_array_length(v_isi->'siswa'), 'setoran', jsonb_array_length(v_isi->'setoran'),
    'penarikan', jsonb_array_length(v_isi->'penarikan')))
  returning id into v_id;
  -- Simpan secukupnya supaya database gratis tidak penuh.
  v_simpan := case p_jenis when 'mingguan' then 4 when 'manual' then 5 else 3 end;
  delete from public.cadangan c where c.jenis = p_jenis
    and c.id not in (select id from public.cadangan where jenis = p_jenis order by id desc limit v_simpan);
  return v_id;
end $$;
revoke execute on function public.buat_cadangan(text, text) from public, anon, authenticated;

-- Tombol "Buat cadangan sekarang" (khusus admin).
create or replace function public.cadangan_sekarang() returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh membuat cadangan.'; end if;
  return public.buat_cadangan('manual', 'Dibuat oleh ' || coalesce((select nama from public.pengguna where id = auth.uid()), 'admin'));
end $$;
revoke execute on function public.cadangan_sekarang() from public, anon;
grant  execute on function public.cadangan_sekarang() to authenticated;

-- Menghapus siswa beserta SELURUH datanya (setoran, penarikan, akun)
-- dalam satu transaksi. Salinannya disimpan dulu di tabel cadangan agar
-- bisa dipulihkan admin. Hanya dipanggil fungsi kelola-pengguna (service_role).
create or replace function public.hapus_data_siswa(p_siswa uuid) returns json
language plpgsql security definer set search_path = public as $$
declare n_setor integer; n_tarik integer; v_isi jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(p_siswa::text));
  select jsonb_build_object(
      'versi', 6,
      'siswa', to_jsonb(s),
      'pengguna', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nama', p.nama, 'peran', p.peran)) from public.pengguna p where p.siswa_id = s.id), '[]'::jsonb),
      'setoran', coalesce((select jsonb_agg(to_jsonb(t) order by t.dibuat_pada, t.id) from public.setoran t where t.siswa_id = s.id), '[]'::jsonb),
      'penarikan', coalesce((select jsonb_agg(to_jsonb(t) order by t.dibuat_pada, t.id) from public.penarikan t where t.siswa_id = s.id), '[]'::jsonb))
    into v_isi
    from public.siswa s where s.id = p_siswa;
  if v_isi is not null then
    insert into public.cadangan (jenis, keterangan, isi, ringkas)
    values ('hapus-siswa', (v_isi->'siswa'->>'nama') || ' · ' || (v_isi->'siswa'->>'kelas') || ' · NIS ' || coalesce(v_isi->'siswa'->>'nis', '-'), v_isi,
      jsonb_build_object('siswa', 1, 'setoran', jsonb_array_length(v_isi->'setoran'), 'penarikan', jsonb_array_length(v_isi->'penarikan'),
        'saldo', coalesce((select sum((x->>'nilai')::integer) from jsonb_array_elements(v_isi->'setoran') x), 0)
               - coalesce((select sum((x->>'jumlah')::integer) from jsonb_array_elements(v_isi->'penarikan') x), 0)));
    delete from public.cadangan c where c.jenis = 'hapus-siswa'
      and c.id not in (select id from public.cadangan where jenis = 'hapus-siswa' order by id desc limit 200);
  end if;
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

-- Memulihkan siswa yang terhapus beserta riwayatnya (khusus admin).
-- Akun login tidak ikut pulih: buat akun baru dengan NIS yang sama.
create or replace function public.pulihkan_siswa(p_id bigint) returns json
language plpgsql security definer set search_path = public as $$
declare c public.cadangan; s jsonb; n_s integer; n_t integer;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh memulihkan data.'; end if;
  select * into c from public.cadangan where id = p_id for update;
  if not found or c.jenis <> 'hapus-siswa' then raise exception 'Cadangan siswa tidak ditemukan.'; end if;
  if c.dipulihkan_pada is not null then raise exception 'Data siswa ini sudah pernah dipulihkan.'; end if;
  s := c.isi->'siswa';
  if exists (select 1 from public.siswa where id = (s->>'id')::uuid) then raise exception 'Data siswa ini sudah ada.'; end if;
  if s->>'nis' is not null and exists (select 1 from public.siswa where nis = s->>'nis') then
    raise exception 'NIS % sudah dipakai siswa lain. Ubah NIS siswa tersebut dulu.', s->>'nis';
  end if;
  perform set_config('bank.pulihkan', 'ya', true);
  insert into public.siswa (id, nama, kelas, nis, aktif, dibuat_pada)
  values ((s->>'id')::uuid, s->>'nama', s->>'kelas', s->>'nis', true, coalesce((s->>'dibuat_pada')::timestamptz, now()));
  insert into public.setoran (siswa_id, jenis_id, berat_kg, harga_per_kg, nilai, petugas_id, petugas_nama, dibuat_pada)
  select (s->>'id')::uuid, x.jenis_id, x.berat_kg, x.harga_per_kg, x.nilai,
         (select p.id from public.pengguna p where p.id = x.petugas_id), x.petugas_nama, x.dibuat_pada
    from jsonb_to_recordset(c.isi->'setoran') as x(jenis_id smallint, berat_kg numeric, harga_per_kg integer, nilai integer,
         petugas_id uuid, petugas_nama text, dibuat_pada timestamptz);
  get diagnostics n_s = row_count;
  insert into public.penarikan (siswa_id, jumlah, keterangan, petugas_id, petugas_nama, dibuat_pada)
  select (s->>'id')::uuid, x.jumlah, x.keterangan,
         (select p.id from public.pengguna p where p.id = x.petugas_id), x.petugas_nama, x.dibuat_pada
    from jsonb_to_recordset(c.isi->'penarikan') as x(jumlah integer, keterangan text, petugas_id uuid, petugas_nama text, dibuat_pada timestamptz);
  get diagnostics n_t = row_count;
  perform set_config('bank.pulihkan', '', true);
  update public.cadangan set dipulihkan_pada = now() where id = p_id;
  return json_build_object('nama', s->>'nama', 'nis', s->>'nis', 'setoran', n_s, 'penarikan', n_t);
end $$;
revoke execute on function public.pulihkan_siswa(bigint) from public, anon;
grant  execute on function public.pulihkan_siswa(bigint) to authenticated;

-- Naik kelas massal (khusus admin). peta = {"X-1":"XI-1","XII-3":"LULUS 2027",...}
-- Semua kelas diganti sekaligus dalam satu perintah, jadi X->XI dan XI->XII
-- tidak saling menimpa. Cadangan dibuat dulu secara otomatis.
create or replace function public.naik_kelas(peta jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh menaikkan kelas.';
  end if;
  if jsonb_typeof(peta) is distinct from 'object' then
    raise exception 'Data kelas tidak valid.';
  end if;
  if exists (select 1 from public.siswa s where peta ? s.kelas
               and length(trim(coalesce(peta->>s.kelas, ''))) > 0 and left(upper(trim(peta->>s.kelas)), 30) <> s.kelas) then
    perform public.buat_cadangan('naik-kelas', 'Otomatis sebelum naik kelas');
  end if;
  update public.siswa s
     set kelas = left(upper(trim(peta->>s.kelas)), 30)
   where peta ? s.kelas
     and length(trim(coalesce(peta->>s.kelas, ''))) > 0
     and left(upper(trim(peta->>s.kelas)), 30) <> s.kelas;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.naik_kelas(jsonb) from public, anon;
grant  execute on function public.naik_kelas(jsonb) to authenticated;

-- Jadwal cadangan otomatis: setiap Senin pukul 01.00 WIB (Minggu 18.00 UTC).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('cadangan-mingguan', '0 18 * * 0', $$select public.buat_cadangan('mingguan', 'Cadangan otomatis mingguan')$$);

-- =====================================================================
-- Uji aturan saldo dan hak akses di database.
-- Cara pakai: Supabase Dashboard > SQL Editor > tempel seluruh isi file
-- ini > Run. Hasil yang benar (14 uji): satu baris "SEMUA UJI LULUS".
-- Kalau ada aturan yang rusak, muncul pesan "GAGAL: ...".
--
-- Aman untuk database yang sedang dipakai: semua data uji dibuat di dalam
-- satu transaksi lalu dibatalkan (ROLLBACK) di akhir. Hanya nomor urut
-- (id) setoran/penarikan yang terlewat beberapa angka.
-- =====================================================================
begin;

-- Akun uji: admin, petugas, siswa (milik siswa A). Siswa B tanpa akun.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'uji-admin@uji.invalid'),
  ('00000000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated', 'uji-petugas@uji.invalid'),
  ('00000000-0000-4000-8000-0000000000a3', 'authenticated', 'authenticated', 'uji-siswa@uji.invalid');
insert into public.siswa (id, nama, kelas, nis) values
  ('00000000-0000-4000-8000-0000000000b1', 'Uji Siswa A', 'UJI-1', 'uji-a-0001'),
  ('00000000-0000-4000-8000-0000000000b2', 'Uji Siswa B', 'UJI-1', 'uji-b-0002');
insert into public.pengguna (id, nama, peran, siswa_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Uji Admin', 'admin', null),
  ('00000000-0000-4000-8000-0000000000a2', 'Uji Petugas', 'petugas', null),
  ('00000000-0000-4000-8000-0000000000a3', 'Uji Siswa A', 'siswa', '00000000-0000-4000-8000-0000000000b1');
insert into public.jenis_sampah (nama, harga_per_kg) values ('Uji Jenis', 1000);

-- Bertindak sebagai akun tertentu (seperti permintaan dari aplikasi).
create function pg_temp.sebagai(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.saldo(p uuid) returns integer language sql as $$
  select coalesce((select sum(nilai) from public.setoran where siswa_id = p), 0)
       - coalesce((select sum(jumlah) from public.penarikan where siswa_id = p), 0);
$$;

do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000b1';
  b uuid := '00000000-0000-4000-8000-0000000000b2';
  j smallint := (select id from public.jenis_sampah where nama = 'Uji Jenis');
  n integer; id_setor bigint; id_cad bigint; pesan text;
begin
  -- 1. Petugas mencatat setoran: nilai dihitung database dari harga (bukan dari aplikasi).
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a2');
  insert into public.setoran (siswa_id, jenis_id, berat_kg, nilai) values (a, j, 2.5, 999999) returning id into id_setor;
  insert into public.setoran (siswa_id, jenis_id, berat_kg) values (b, j, 1);
  execute 'reset role';
  assert (select nilai from public.setoran where id = id_setor) = 2500, 'GAGAL: nilai setoran 2,5 kg x Rp1.000 harus Rp2.500';
  assert (select petugas_nama from public.setoran where id = id_setor) = 'Uji Petugas', 'GAGAL: nama pencatat tidak tersimpan';

  -- 2. Petugas tidak boleh menarik saldo.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a2');
  begin
    insert into public.penarikan (siswa_id, jumlah) values (a, 100);
    raise exception 'GAGAL: petugas bisa menarik saldo';
  exception when insufficient_privilege then null;
  end;
  -- 3. Petugas tidak boleh membatalkan setoran (baris tidak terhapus).
  delete from public.setoran where id = id_setor;
  execute 'reset role';
  assert exists (select 1 from public.setoran where id = id_setor), 'GAGAL: petugas bisa membatalkan setoran';

  -- 4. Admin: penarikan melebihi saldo ditolak.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a1');
  begin
    insert into public.penarikan (siswa_id, jumlah) values (a, 2501);
    raise exception 'GAGAL: penarikan melebihi saldo diterima';
  exception when raise_exception then
    get stacked diagnostics pesan = message_text;
    if pesan not like 'Saldo tidak cukup%' then raise; end if;
  end;
  -- 5. Admin: penarikan sesuai saldo diterima, saldo berkurang.
  insert into public.penarikan (siswa_id, jumlah) values (a, 2000);
  execute 'reset role';
  assert pg_temp.saldo(a) = 500, 'GAGAL: saldo setelah tarik Rp2.000 harus Rp500';
  assert (select saldo from public.saldo_siswa where siswa_id = a) = 500, 'GAGAL: tampilan saldo_siswa tidak sama';

  -- 6. Admin: membatalkan setoran yang sudah ditarik (saldo jadi minus) ditolak.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a1');
  begin
    delete from public.setoran where id = id_setor;
    raise exception 'GAGAL: pembatalan setoran yang membuat saldo minus diterima';
  exception when raise_exception then
    get stacked diagnostics pesan = message_text;
    if pesan not like 'Setoran tidak bisa dibatalkan%' then raise; end if;
  end;
  execute 'reset role';

  -- 7. Siswa hanya melihat datanya sendiri dan tidak bisa mencatat setoran.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a3');
  select count(*) into n from public.siswa where id in (a, b);
  assert n = 1, 'GAGAL: siswa bisa melihat data siswa lain';
  select count(*) into n from public.setoran where siswa_id = b;
  assert n = 0, 'GAGAL: siswa bisa melihat setoran siswa lain';
  begin
    insert into public.setoran (siswa_id, jenis_id, berat_kg) values (a, j, 1);
    raise exception 'GAGAL: siswa bisa mencatat setoran';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  -- 8. Tanpa login: tidak ada data yang terbaca.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  select count(*) into n from public.siswa;
  assert n = 0, 'GAGAL: data siswa terbaca tanpa login';
  execute 'reset role';

  -- 9. Hapus siswa: seluruh datanya terhapus dan salinannya masuk cadangan.
  perform public.hapus_data_siswa(a);
  assert not exists (select 1 from public.siswa where id = a), 'GAGAL: siswa tidak terhapus';
  assert not exists (select 1 from public.setoran where siswa_id = a), 'GAGAL: setoran siswa tidak ikut terhapus';
  select id into id_cad from public.cadangan where jenis = 'hapus-siswa' and isi->'siswa'->>'id' = a::text order by id desc limit 1;
  assert id_cad is not null, 'GAGAL: salinan siswa terhapus tidak ada di cadangan';
  assert (select (ringkas->>'saldo')::integer from public.cadangan where id = id_cad) = 500, 'GAGAL: saldo di cadangan harus Rp500';

  -- 10. Admin memulihkan siswa: saldo kembali persis.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a1');
  perform public.pulihkan_siswa(id_cad);
  execute 'reset role';
  assert pg_temp.saldo(a) = 500, 'GAGAL: saldo setelah dipulihkan harus Rp500';
  assert (select sum(nilai) from public.setoran where siswa_id = a) = 2500, 'GAGAL: nilai setoran berubah setelah dipulihkan';

  -- 11. Petugas tidak boleh menambah jenis sampah.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a2');
  begin
    insert into public.jenis_sampah (nama, harga_per_kg) values ('Uji Jenis Petugas', 1);
    raise exception 'GAGAL: petugas bisa menambah jenis sampah';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  -- 12. Admin menambah jenis baru lalu menonaktifkannya.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a1');
  insert into public.jenis_sampah (nama, harga_per_kg) values ('Uji Jenis Baru', 3000);
  update public.jenis_sampah set aktif = false where nama = 'Uji Jenis Baru';
  execute 'reset role';
  assert (select aktif from public.jenis_sampah where nama = 'Uji Jenis Baru') = false, 'GAGAL: admin tidak bisa menonaktifkan jenis sampah';

  -- 13. Setoran untuk jenis yang dinonaktifkan ditolak.
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a2');
  begin
    insert into public.setoran (siswa_id, jenis_id, berat_kg)
      values (b, (select id from public.jenis_sampah where nama = 'Uji Jenis Baru'), 1);
    raise exception 'GAGAL: setoran untuk jenis nonaktif diterima';
  exception when raise_exception then
    get stacked diagnostics pesan = message_text;
    if pesan not like 'Jenis sampah ini sudah tidak dipakai%' then raise; end if;
  end;
  execute 'reset role';

  -- 14. Peringkat: dua siswa bernama sama di kelas yang sama, hanya baris milik sendiri yang bertanda "saya".
  --     Akun siswa A ikut terhapus di uji 9 (pemulihan tidak mengembalikan akun), jadi dibuat ulang dulu.
  insert into public.pengguna (id, nama, peran, siswa_id) values ('00000000-0000-4000-8000-0000000000a3', 'Uji Siswa A', 'siswa', a);
  update public.siswa set nama = 'Uji Siswa A' where id = b;
  perform pg_temp.sebagai('00000000-0000-4000-8000-0000000000a3');
  select count(*) into n from json_array_elements(public.peringkat(now() - interval '1 day', now() + interval '1 day', 50)->'siswa') x
   where x->>'nama' = 'Uji Siswa A' and (x->>'saya')::boolean;
  assert n = 1, 'GAGAL: penanda "saya" di peringkat harus tepat satu baris';
  select count(*) into n from json_array_elements(public.peringkat(now() - interval '1 day', now() + interval '1 day', 50)->'siswa') x
   where (x->>'saya')::boolean and (x->>'kg')::numeric = 2.5;
  assert n = 1, 'GAGAL: penanda "saya" di peringkat jatuh ke siswa lain';
  execute 'reset role';
end $$;

rollback;
-- Baris ini hanya tercapai kalau semua uji di atas lulus.
select 'SEMUA UJI LULUS' as hasil;

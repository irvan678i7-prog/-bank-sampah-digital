// ================================================================
// Pengaturan aplikasi. Isi dua baris Supabase di bawah ini dari
// Supabase Dashboard > Project Settings > API (atau "API Keys"):
//   SUPABASE_URL      = Project URL
//   SUPABASE_ANON_KEY = anon public key / publishable key
// Kunci ini memang aman ditaruh di aplikasi: data tetap dilindungi
// oleh aturan keamanan (RLS) di database. JANGAN pernah memasukkan
// "service_role" / "secret key" ke file ini.
//
// DOMAIN_SISWA harus sama dengan yang ada di fungsi kelola-pengguna.
// Biarkan apa adanya kecuali panduan meminta Anda mengubahnya.
//
// Kalau dua baris Supabase dibiarkan kosong, aplikasi berjalan dalam
// MODE DEMO: data contoh disimpan di browser saja.
// ================================================================
window.APP_CONFIG = {
  NAMA_SEKOLAH: "SMA Muhammadiyah Al-Ghifari",
  NAMA_PROGRAM: "Tabungan Hijau",
  LOKASI: "Batanghari",            // dicetak di kolom tanda tangan laporan PDF
  SUPABASE_URL: "https://lnqzmwmnvnqkjlecfqxg.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucXptd21udm5xa2psZWNmcXhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTMyNDEsImV4cCI6MjExMjg4OTI0MX0.YoXGprSZHlHa9JTS3Ww-IWyo4TbjFBbnqhHJCqNzGHc",
  DOMAIN_SISWA: "siswa.banksampah.example"
};

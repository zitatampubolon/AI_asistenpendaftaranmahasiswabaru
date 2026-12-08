# Catatan Perbaikan AI SMART PMB UNPRI

## Penyebab utama
File `data/pmb-info.json` pada ZIP awal masih berupa data contoh/kosong. Karena itu model Llama 3.2 tidak menerima fakta PMB yang bisa dipakai untuk menjawab. Model sebelumnya tetap diminta menjawab sehingga berisiko menghasilkan persyaratan atau informasi umum yang tidak terverifikasi.

## Perubahan
1. `server.js`
   - Membaca dan memvalidasi JSON dengan penanganan error yang jelas.
   - Memeriksa apakah data PMB benar-benar sudah diisi.
   - Mengidentifikasi topik pertanyaan (program studi, biaya, jadwal, persyaratan, kontak, tautan).
   - Jika data untuk topik yang ditanya kosong, server menjawab bahwa data belum tersedia dan tidak meminta Ollama mengarang jawaban.
   - Mengirim data yang relevan ke Ollama dengan instruksi grounding yang lebih ketat dan temperatur lebih rendah.
   - Mendukung riwayat percakapan dari frontend.
   - Menambahkan status `dataReady` pada endpoint `/api/health`.
2. `public/script.js`
   - Mengirim maksimal 8 pesan riwayat percakapan ke backend.
   - Menyimpan percakapan selama halaman masih terbuka.
   - Menampilkan status jika data PMB belum diisi.
   - Mempertahankan teks jawaban apa adanya dengan baris baru.

## Penting sebelum digunakan
ZIP awal tidak berisi data resmi PMB UNPRI. Isi `data/pmb-info.json` dengan informasi resmi dan sudah diverifikasi. Jangan mengisi biaya, persyaratan, jadwal, atau kontak berdasarkan perkiraan.

Contoh format pengisian:
```json
{
  "kampus": "Universitas Prima Indonesia (UNPRI)",
  "catatan": "Data PMB resmi, diperbarui 2026-12-03",
  "program_studi": [
    { "nama": "ISI NAMA PRODI RESMI", "fakultas": "ISI FAKULTAS RESMI" }
  ],
  "biaya": {
    "keterangan": "ISI RINCIAN BIAYA RESMI"
  },
  "jadwal_pendaftaran": {
    "keterangan": "ISI JADWAL RESMI"
  },
  "persyaratan": [
    { "nama": "ISI PERSYARATAN RESMI", "keterangan": "ISI KETERANGAN RESMI" }
  ],
  "kontak_resmi": {
    "telepon": "ISI NOMOR RESMI",
    "email": "ISI EMAIL RESMI"
  },
  "tautan_resmi": {
    "website": "ISI TAUTAN RESMI"
  }
}
```

## Menjalankan
1. Ekstrak ZIP ke folder baru.
2. Salin `.env.example` menjadi `.env` dan pastikan `OLLAMA_URL=http://127.0.0.1:11434`, `OLLAMA_MODEL=llama3.2`.
3. Jalankan `npm install` satu kali.
4. Pastikan Ollama aktif dan `ollama list` menampilkan `llama3.2`.
5. Jalankan `npm start`.
6. Buka `http://localhost:3000`.
7. Periksa `/api/health`. `dataReady` harus bernilai `true` setelah data PMB diisi.

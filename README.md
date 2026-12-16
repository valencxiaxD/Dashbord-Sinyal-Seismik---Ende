# SeismoPulse — Next.js Seismic Analysis Dashboard

Dashboard Next.js 14 untuk analisis sinyal MiniSEED stasiun `II.KAPI`. Aplikasi membaca dan mendekompresi data serta menjalankan preprocessing, FFT, Welch PSD, SNR, filter Butterworth, tabel, dan visualisasi langsung di browser.

## Menjalankan Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Tidak perlu Python, FastAPI, atau service backend.

Dataset bawaan disajikan sebagai aset statis dari `public/data/ende_signal_seismic.miniseed`. Pengguna juga dapat mengunggah file MiniSEED yang kontinu dan sampling rate-nya konsisten; file diproses di browser dan tidak diunggah ke server.

## Deploy ke Vercel

1. Import repository ke Vercel.
2. Pilih folder `seismic-nextjs-dashboard` sebagai **Root Directory**.
3. Gunakan preset **Next.js** dan perintah build `npm run build`.
4. Deploy tanpa environment variable atau konfigurasi backend.

Halaman dashboard dan dataset dibangun/disajikan sebagai konten statis. Tidak ada fungsi Python/API yang perlu tetap hidup atau di-ping agar dashboard berfungsi.

## Batasan Mode Browser

- EarthScope live fetch, prediksi fase TauP, koreksi respons instrumen, dan perbandingan sensor terkalibrasi tidak disediakan.
- Untuk segmentasi analisis, kedatangan P menggunakan acuan relatif 60 detik dari awal rekaman; ini bukan prediksi waktu tiba geofisika.
- Data dan perhitungan berada di perangkat pengguna; ukuran file dan kinerja analisis bergantung pada browser/perangkat.

# BPOM KAWE - Sistem Informasi Obat dan Alat Kesehatan

Dashboard sistem informasi untuk manajemen data registrasi obat dan alat kesehatan BPOM dengan sistem autentikasi admin.

## 🔐 Fitur Autentikasi

Aplikasi ini dilengkapi dengan sistem autentikasi **khusus untuk admin internal**. Semua akses ke dashboard dan API dilindungi dengan autentikasi.

### Fitur Keamanan:
- ✅ Registrasi admin baru
- ✅ Login dengan username dan password
- ✅ Session management (24 jam)
- ✅ Password hashing dengan bcrypt
- ✅ Protected routes untuk semua API endpoints
- ✅ Automatic redirect jika belum login

## 🚀 Cara Menjalankan

**Prerequisites:** Node.js

1. Install dependencies:
   ```bash
   npm install
   ```

2. Jalankan aplikasi:
   ```bash
   npm start
   ```

3. Buka browser dan akses: `http://localhost:3000`

## 📝 Cara Menggunakan

### Pertama Kali (Registrasi Admin)

1. Akses `http://localhost:3000` - Anda akan diarahkan ke halaman login
2. Klik link **"Daftar di sini"** untuk membuat akun admin pertama
3. Isi form registrasi:
   - Nama Lengkap
   - Username
   - Password (minimal 6 karakter)
   - Konfirmasi Password
4. Klik **"Daftar"**
5. Setelah berhasil, Anda akan diarahkan ke halaman login

### Login Admin

1. Akses `http://localhost:3000/login.html`
2. Masukkan username dan password
3. Klik **"Login"**
4. Anda akan diarahkan ke dashboard utama

### Menggunakan Dashboard

Setelah login, Anda dapat:
- Melihat statistik registrasi produk per tahun
- Melihat grafik registrasi bulanan
- Mengelola data obat dan alat kesehatan
- Menambah, edit, dan hapus produk
- Logout dari sistem

### Logout

Klik tombol **"Logout"** di pojok kanan atas header untuk keluar dari sistem.

## 🔒 Keamanan

- Semua route API dilindungi dengan middleware `requireAuth`
- Password di-hash menggunakan bcryptjs
- Session disimpan secara aman dengan express-session
- Automatic session expiry setelah 24 jam
- Redirect otomatis ke login jika session expired

## 📂 Struktur Database

Database SQLite (`products.db`) berisi 2 tabel:

1. **products** - Data obat dan alat kesehatan
2. **admins** - Data admin yang terdaftar (username, hashed password, nama lengkap)

## 🛠 Teknologi

- **Backend:** Node.js, Express.js
- **Database:** SQLite3
- **Authentication:** express-session, bcryptjs
- **Frontend:** HTML, CSS, JavaScript (Vanilla)
- **Charts:** Chart.js

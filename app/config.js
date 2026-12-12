const { app } = require('electron');
const fs = require('fs');
const path = require('path');

// Ambil direktori penyimpanan konfigurasi:
// - Mode Production (sudah di-build): folder AppData / userData milik OS
// - Mode Development: folder root proyek
function getConfigDirectory() {
  if (app && app.isPackaged) {
    return path.join(app.getPath('userData'), 'runtime');
  }
  return path.join(process.cwd(), 'runtime');
}

const CONFIG_FILE = path.join(getConfigDirectory(), 'default-printer.txt');

// Membaca nama printer default dari file text
function getDefaultPrinter() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const printerName = fs.readFileSync(CONFIG_FILE, 'utf8').trim();
      return printerName || null;
    }
  } catch (error) {
    console.error('Gagal membaca file konfigurasi:', error.message);
  }
  return null;
}

// Menyimpan nama printer default ke file text
function setDefaultPrinter(printerName) {
  const dir = getConfigDirectory();
  // Pastikan folder tujuan sudah ada sebelum menulis file
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(CONFIG_FILE, printerName.trim(), 'utf8');
  return printerName.trim();
}

module.exports = {
  getConfigDirectory,
  getDefaultPrinter,
  setDefaultPrinter,
};
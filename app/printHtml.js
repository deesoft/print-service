const { BrowserWindow } = require('electron');

/**
 * Mencetak string HTML secara silent menggunakan hidden BrowserWindow Electron
 * @param {Object} options
 * @param {string} options.html - String HTML lengkap
 * @param {string} options.printerName - Nama printer tujuan (sesuai OS)
 * @param {Object} [options.printOptions] - Opsi tambahan Electron print (pageSize, margins, landscape, dll)
 */
function printHtmlSilent({ html, printerName, printOptions = {} }) {
    return new Promise((resolve, reject) => {
        // 1. Buat BrowserWindow tersembunyi
        const printWin = new BrowserWindow({
            show: false,
            width: 800,
            height: 600,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true
            }
        });

        const cleanup = () => {
            if (!printWin.isDestroyed()) {
                printWin.close();
            }
        };

        // 2. Tangani jika gagal memuat HTML
        printWin.webContents.on('did-fail-load', (_, errorCode, errorDescription) => {
            cleanup();
            reject(new Error(`Gagal merender HTML (${errorCode}): ${errorDescription}`));
        });

        // 3. Setelah HTML & CSS selesai dirender, jalankan silent print
        printWin.webContents.on('did-finish-load', () => {
            // Beri jeda singkat 150ms agar font/gambar lokal selesai ter-layout
            setTimeout(() => {
                const defaultElectronPrintOptions = {
                    silent: true,
                    deviceName: printerName,
                    printBackground: true, // Cetak warna background & border CSS
                    margins: { marginType: 'default' },
                    ...(printOptions || {})
                };

                printWin.webContents.print(defaultElectronPrintOptions, (success, failureReason) => {
                    cleanup();
                    if (!success) {
                        return reject(new Error(`Gagal cetak HTML: ${failureReason || 'Unknown error'}`));
                    }
                    resolve({ printed: true, printer: printerName });
                });
            }, 150);
        });

        // 4. Muat konten HTML lewat Data URI UTF-8
        const encodedHtml = encodeURIComponent(html);
        printWin.loadURL(`data:text/html;charset=utf-8,${encodedHtml}`);
    });
}

module.exports = { printHtmlSilent };
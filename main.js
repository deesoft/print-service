const { app, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { startServer, PORT } = require('./app/service');

let tray = null;

// Mencegah aplikasi terbuka dua kali (Single Instance)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
}

// --- 2. SETUP SYSTEM TRAY & AUTO-START ---
app.whenReady().then(() => {
    // Otomatis jalan saat Windows menyala (berlaku setelah aplikasi di-build jadi .exe)
    if (app.isPackaged) {
        app.setLoginItemSettings({
            openAtLogin: true,
            path: app.getPath('exe')
        });
    }

    startServer();

    // Buat ikon di pojok kanan bawah Windows (System Tray)
    const iconPath = path.join(__dirname, 'icon.png');
    tray = new Tray(nativeImage.createFromPath(iconPath));
    
    const contextMenu = Menu.buildFromTemplate([
        { label: `Print Service Aktif (Port ${PORT})`, enabled: false },
        { type: 'separator' },
        { label: 'Keluar', click: () => app.quit() }
    ]);

    tray.setToolTip('Dot Matrix Print Service');
    tray.setContextMenu(contextMenu);
});

// Jangan matikan aplikasi meskipun tidak ada jendela yang terbuka
app.on('window-all-closed', (e) => e.preventDefault());
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { getAllPrinters, getPrinterByName } = require('@printers/printers');


const runtimePath = path.join(__dirname, '../runtime');
const CONFIG_DEFAULT_PRINTER_SHARE = path.join(runtimePath, 'default_printer_share.txt');
const PORT = process.env.PORT || 3005;

if (!fs.existsSync(runtimePath)) {
    fs.mkdirSync(runtimePath, { recursive: true });
}
function defaultPrinterShare() {
    if (fs.existsSync(CONFIG_DEFAULT_PRINTER_SHARE)) {
        return fs.readFileSync(CONFIG_DEFAULT_PRINTER_SHARE, 'utf-8').trim();
    }
    return null;
}
const sendJSON = (res, statusCode, data) => {
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
};

// Helper untuk membaca request body (untuk POST/PUT)
const parseBody = (req) => {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });
        req.on('end', () => {
            try {
                resolve(body);
            } catch (err) {
                reject(err);
            }
        });
    });
};

const server = http.createServer(async (req, res) => {
    // 1. Tangani Preflight Request (CORS) dari Browser
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        return res.end();
    }

    // 2. Endpoint GET /printers -> List nama printer Windows
    if (req.method === 'GET' && req.url === '/printers') {
        const printers = await getAllPrinters();
        return sendJSON(res, 200, { status: 'success', printers: printers.map(p => ({ name: p.name, driverName: p.driverName, portName: p.portName })) });
    }

    if (req.method === 'GET' && req.url === '/status') {
        const shareName = defaultPrinterShare();
        if (!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const printer = await getPrinterByName(shareName);
        if (!printer) {
            return sendJSON(res, 404, { status: 'error', message: `Printer dengan share name '${shareName}' tidak ditemukan.` });
        }
        return sendJSON(res, 200, { status: 'success', defaultPrinter: shareName, printerStatus: printer });
    }

    if (req.method === 'POST' && req.url === '/set-default-printer') {
        let body = await parseBody(req).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        fs.writeFileSync(CONFIG_DEFAULT_PRINTER_SHARE, body, 'utf-8');
        return sendJSON(res, 200, { status: 'success', message: 'Berhasil set default printer' });
    }

    if (req.method === 'POST' && req.url === '/print') {
        let rawText = await parseBody(req).then(data => atob(data)).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if (!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const printer = await getPrinterByName(shareName);
        if (!printer) {
            return sendJSON(res, 404, { status: 'error', message: `Printer dengan share name '${shareName}' tidak ditemukan.` });
        }
        const rawBytes = Buffer.from(rawText, 'latin1');
        const jobId = await printer.printBytes(rawBytes, {
            jobName: `Print-Service-${Date.now()}`
        });

        return sendJSON(res, 200, {
            status: 'success',
            message: 'Berhasil dikirim ke printer',
            jobId: jobId
        });
    }

    if (req.method === 'POST' && req.url === '/prints') {
        let rawTexts = await parseBody(req).then(data => JSON.parse(data)).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if (!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const printer = await getPrinterByName(shareName);
        if (!printer) {
            return sendJSON(res, 404, { status: 'error', message: `Printer dengan share name '${shareName}' tidak ditemukan.` });
        }

        if (!Array.isArray(rawTexts)) {
            return sendJSON(res, 400, { status: 'error', message: 'Body request harus berupa array' });
        }
        for (let i = 0; i < rawTexts.length; i++) {
            const rawText = atob(rawTexts[i]);
            const rawBytes = Buffer.from(rawText, 'latin1');
            printer.printBytes(rawBytes, {
                jobName: `Print-Service-${Date.now()}-${i}`
            });
        }
        return sendJSON(res, 200, {
            status: 'success',
            message: 'Berhasil dikirim ke printer',
        });
    }

    if (req.method === 'POST' && req.url === '/print-raw') {
        let rawText = await parseBody(req).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if (!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const printer = await getPrinterByName(shareName);
        if (!printer) {
            return sendJSON(res, 404, { status: 'error', message: `Printer dengan share name '${shareName}' tidak ditemukan.` });
        }
        const rawBytes = Buffer.from(rawText, 'latin1');
        const jobId = await printer.printBytes(rawBytes, {
            jobName: `Print-Service-${Date.now()}`
        });

        return sendJSON(res, 200, {
            status: 'success',
            message: 'Berhasil dikirim ke printer',
            jobId: jobId
        });
    }

    if (req.method === 'POST' && req.url === '/prints-raw') {
        let rawTexts = await parseBody(req).then(data => JSON.parse(data)).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if (!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const printer = await getPrinterByName(shareName);
        if (!printer) {
            return sendJSON(res, 404, { status: 'error', message: `Printer dengan share name '${shareName}' tidak ditemukan.` });
        }

        if (!Array.isArray(rawTexts)) {
            return sendJSON(res, 400, { status: 'error', message: 'Body request harus berupa array' });
        }
        for (let i = 0; i < rawTexts.length; i++) {
            const rawBytes = Buffer.from(rawTexts[i], 'latin1');
            printer.printBytes(rawBytes, {
                jobName: `Print-Service-${Date.now()}-${i}`
            });
        }
        return sendJSON(res, 200, {
            status: 'success',
            message: 'Berhasil dikirim ke printer',
        });
    }

    // 4. Jika URL tidak ditemukan (404)
    sendJSON(res, 404, { status: 'error', message: 'Endpoint tidak ditemukan' });
});

server.listen(PORT, () => {
    console.log(`Print Service berjalan di http://localhost:${PORT}`);
});

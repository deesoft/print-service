const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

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
        const command = 'powershell -Command "Get-Printer | Select-Object Name, PortName, DriverName, Shared, ShareName | ConvertTo-Json"';

        exec(command, (error, stdout) => {
            if (error) {
                return sendJSON(res, 500, { status: 'error', message: error.message });
            }
            try {
                const rawData = JSON.parse(stdout || '[]');
                const printers = Array.isArray(rawData) ? rawData : [rawData];
                return sendJSON(res, 200, { status: 'success', printers });
            } catch (e) {
                return sendJSON(res, 500, { status: 'error', message: 'Gagal parsing data printer' });
            }
        });
        return;
    }

    if (req.method === 'GET' && req.url === '/status') {
        const shareName = defaultPrinterShare();
        if(!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const command = `powershell -Command "Get-Printer -Name '${shareName}' | Select-Object Name, PrinterStatus | ConvertTo-Json"`;

        exec(command, (error, stdout) => {
            if (error) {
                return sendJSON(res, 500, { status: 'error', message: error.message });
            }
            try {
                const rawData = JSON.parse(stdout || '{}');
                return sendJSON(res, 200, { status: 'success', printerStatus: rawData });
            } catch (e) {
                return sendJSON(res, 500, { status: 'error', message: 'Gagal parsing data status printer' });
            }
        });
        return;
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
        if(!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const targetPrinter = `\\\\localhost\\${shareName}`;
        const tempFile = path.join(runtimeDir, `print_${Date.now()}.txt`);
        fs.writeFileSync(tempFile, rawText, 'binary');

        exec(`copy /b "${tempFile}" "${targetPrinter}"`, (error) => {
            if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

            if (error) {
                return sendJSON(res, 500, { status: 'error', message: error.message });
            }
            return sendJSON(res, 200, { status: 'success', message: 'Berhasil dikirim ke printer' });
        });        
        return;
    }

    if (req.method === 'POST' && req.url === '/prints') {
        let rawTexts = await parseBody(req).then(data => JSON.parse(data)).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if(!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const targetPrinter = `\\\\localhost\\${shareName}`;
        if (!Array.isArray(rawTexts)) {
            return sendJSON(res, 400, { status: 'error', message: 'Body request harus berupa array' });
        }
        for (let i = 0; i < rawTexts.length; i++) {
            const rawText = atob(rawTexts[i]);
            const tempFile = path.join(runtimeDir, `print_${Date.now()}_${i}.txt`);
            fs.writeFileSync(tempFile, rawText, 'binary');

            exec(`copy /b "${tempFile}" "${targetPrinter}"`, (error) => {
                if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

                if (error) {
                    return sendJSON(res, 500, { status: 'error', message: error.message });
                }
                if (i === rawTexts.length - 1) {
                    return sendJSON(res, 200, { status: 'success', message: 'Berhasil dikirim ke printer' });
                }
            });
        }
        return;
    }

    if (req.method === 'POST' && req.url === '/print-raw') {
        let rawText = await parseBody(req).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if(!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const targetPrinter = `\\\\localhost\\${shareName}`;
        const tempFile = path.join(runtimeDir, `print_${Date.now()}.txt`);
        fs.writeFileSync(tempFile, rawText, 'binary');

        exec(`copy /b "${tempFile}" "${targetPrinter}"`, (error) => {
            if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

            if (error) {
                return sendJSON(res, 500, { status: 'error', message: error.message });
            }
            return sendJSON(res, 200, { status: 'success', message: 'Berhasil dikirim ke printer' });
        });        
        return;
    }

    if (req.method === 'POST' && req.url === '/prints-raw') {
        let rawTexts = await parseBody(req).then(data => JSON.parse(data)).catch(err => {
            return sendJSON(res, 400, { status: 'error', message: 'Gagal membaca body request' });
        });
        const shareName = defaultPrinterShare();
        if(!shareName) {
            return sendJSON(res, 500, { status: 'error', message: `Default printer share belum diatur. Silakan atur di http://localhost:${PORT}/set-default-printer` });
        }
        const targetPrinter = `\\\\localhost\\${shareName}`;
        if (!Array.isArray(rawTexts)) {
            return sendJSON(res, 400, { status: 'error', message: 'Body request harus berupa array' });
        }
        for (let i = 0; i < rawTexts.length; i++) {
            const rawText = rawTexts[i];
            const tempFile = path.join(runtimeDir, `print_${Date.now()}_${i}.txt`);
            fs.writeFileSync(tempFile, rawText, 'binary');

            exec(`copy /b "${tempFile}" "${targetPrinter}"`, (error) => {
                if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

                if (error) {
                    return sendJSON(res, 500, { status: 'error', message: error.message });
                }
                if (i === rawTexts.length - 1) {
                    return sendJSON(res, 200, { status: 'success', message: 'Berhasil dikirim ke printer' });
                }
            });
        }
        return;
    }

    // 4. Jika URL tidak ditemukan (404)
    sendJSON(res, 404, { status: 'error', message: 'Endpoint tidak ditemukan' });
});

server.listen(PORT, () => {
    console.log(`Print Service berjalan di http://localhost:${PORT}`);
});

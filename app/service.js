const express = require('express');
const cors = require('cors');
const { getAllPrinters, getPrinterByName } = require('@printers/printers');
const { createServer } = require("http");
const { getDefaultPrinter, setDefaultPrinter } = require("./config");
const { startSocketServer } = require("./socket");
const {enqueuePrintJob} = require("./printQueue");
const eventEmitter = require('./emiter');

const path = require('path');
const PORT = 3005; // Port standar untuk print service lokal

const app = express();
const http = createServer(app);
const io = startSocketServer(http);

eventEmitter.on('base:event', (event, job) => {
    if (event === 'jobCompleted') {
        io.volatile.emit('print-job-completed', job);
    }
    if (event === 'jobFailed') {
        io.volatile.emit('print-job-failed', job);
    }
});

// Izinkan request dari aplikasi web lokal maupun domain lain
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ limit: '10mb' }));

app.use(express.static('public'));
app.get('/', (req, res) => {
    res.sendFile('index.html', {
        root: path.resolve(__dirname, '..', 'public'),
        headers: {
            'content-type': 'text/html'
        }
    });
});
// Endpoint cek status service
app.get('/status', (req, res) => {
    res.json({ status: 'running', port: PORT });
});

// 1. GET /printers - Mengambil daftar printer yang terinstal di OS
app.get('/printers', async (req, res) => {
    try {
        const printers = await getAllPrinters();
        res.json({
            success: true,
            data: printers.map(p => ({ name: p.name, driverName: p.driverName, portName: p.portName }))
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Gagal mengambil daftar printer',
            error: error.message
        });
    }
});

// 2. POST /print - Mencetak Raw Text / ESC/P ke Printer Dot Matrix
app.post('/print', async (req, res) => {
    try {
        const { printerName, content, jobName } = req.body;
        if (!content) {
            return res.status(400).json({
                success: false,
                message: 'Parameter "content" wajib diisi.'
            });
        }
        const _printerName = printerName || getDefaultPrinter();
        if (!_printerName) {
            return res.status(400).json({
                success: false,
                message: 'Default printer belum ditentukan. Silakan set default printer terlebih dahulu.'
            });
        }

        const printer = await getPrinterByName(_printerName);
        if (!printer) {
            return res.status(404).json({
                success: false,
                message: `Printer "${_printerName}" tidak ditemukan.`
            });
        }
        const result = enqueuePrintJob({ printerName: _printerName, content, jobName });

        res.json({
            success: true,
            message: 'Perintah cetak berhasil dikirim ke antrean printer.',
            job: result
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Gagal mencetak dokumen',
            error: error.message
        });
    }
});

app.post('/set-default-printer', async (req, res) => {
    try {
        const { printerName } = req.body;
        if (!printerName) {
            return res.status(400).json({
                success: false,
                message: 'Parameter "printerName" wajib diisi.'
            });
        }
        const newPrinter = setDefaultPrinter(printerName);
        io.volatile.emit("default-printer-changed", newPrinter);
        res.json({
            success: true,
            message: `Default printer berhasil diatur ke "${newPrinter}".`
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Gagal menyimpan default printer',
            error: error.message
        });
    }
});

function startServer() {
    return new Promise((resolve) => {
        const server = http.listen(PORT, '127.0.0.1', () => {
            console.log(`Print Service berjalan di http://127.0.0.1:${PORT}`);
            resolve(server);
        });
    });
}

module.exports = { startServer, PORT };

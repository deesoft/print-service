const crypto = require('crypto');
const { getPrinterByName } = require('@printers/printers');
const { printHtmlSilent } = require('./printHtml');
const eventEmitter = require('./emiter');

// Penyimpanan status job di memori
const jobs = new Map();
const queue = [];
let isProcessing = false;

// Bersihkan job lama yang sudah selesai lebih dari 1 jam agar RAM tidak penuh
setInterval(() => {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    for (const [id, job] of jobs.entries()) {
        if ((job.status === 'completed' || job.status === 'failed') && job.updatedAt < oneHourAgo) {
            jobs.delete(id);
            eventEmitter.emit('print:event', 'jobCleared', job);
        }
    }
}, 15 * 60 * 1000);

// 1. Tambahkan tugas cetak ke antrean dan langsung kembalikan detail job
function enqueuePrintJob({ printerName, content, jobName, type = 'raw', printOptions = {} }) {
    const jobId = crypto.randomUUID();
    const now = Date.now();

    const job = {
        jobId,
        type, // 'raw' | 'html'
        printerName,
        jobName: jobName || `Service print #${jobId.slice(0, 6)}`,
        status: 'queued', // 'queued' | 'printing' | 'completed' | 'failed'
        spoolerJobId: null,
        error: null,
        createdAt: now,
        updatedAt: now
    };

    jobs.set(jobId, job);
    queue.push({ jobId, content, type, printOptions });
    eventEmitter.emit('print:event', 'jobQueued', job);

    // Jalankan worker di background tanpa blocking (non-blocking)
    setImmediate(processQueue);

    return job;
}

// 2. Worker background: memproses antrean satu per satu secara berurutan
async function processQueue() {
    if (isProcessing || queue.length === 0) return;

    isProcessing = true;
    const { jobId, content, type, printOptions } = queue.shift();
    const job = jobs.get(jobId);

    if (job) {
        job.status = 'printing';
        job.updatedAt = Date.now();
        eventEmitter.emit('print:event', 'jobPrinting', job);

        try {
            const printer = await getPrinterByName(job.printerName);
            if (!printer) {
                throw new Error(`Printer "${job.printerName}" tidak ditemukan.`);
            }

            if (type === 'html') {
                // Jalur 1: Cetak HTML ke Printer Biasa (Inkjet/Laser/Thermal Grafis)
                await printHtmlSilent({
                    html: content,
                    printerName: job.printerName,
                    printOptions
                });
                job.status = 'completed';
            } else {
                // Bungkus pemanggilan native agar tidak memblokir event loop utama
                const result = await new Promise((resolve, reject) => {
                    setImmediate(() => {
                        try {
                            const rawBuffer = Buffer.from(content, 'binary');
                            const res = printer.printBytes(rawBuffer, { jobName: job.jobName });
                            resolve(res);
                        } catch (err) {
                            reject(err);
                        }
                    });
                });

                job.status = 'completed';
                job.spoolerJobId = result?.id ?? result ?? null;
            }
            job.updatedAt = Date.now();
            eventEmitter.emit('print:event', 'jobCompleted', job);
        } catch (err) {
            job.status = 'failed';
            job.error = err.message;
            job.updatedAt = Date.now();
            eventEmitter.emit('print:event', 'jobFailed', job);
        }
    }

    isProcessing = false;

    // Lanjutkan ke antrean berikutnya jika masih ada
    if (queue.length > 0) {
        setImmediate(processQueue);
    }
}

// 3. Cek status satu job + cek apakah masih ada di antrean spooler OS
function getJobStatus(jobId) {
    const job = jobs.get(jobId);
    if (!job) return null;

    let osSpoolerStatus = null;
    try {
        const printer = getPrinterByName(job.printerName);
        if (printer && typeof printer.getJobs === 'function') {
            const activeOsJobs = printer.getJobs() || [];
            const foundInSpooler = activeOsJobs.find(
                (osJob) => osJob.name === job.jobName || osJob.id === job.spoolerJobId
            );
            osSpoolerStatus = foundInSpooler ? 'in_os_spooler' : 'cleared_from_spooler';
        }
    } catch (_) {
        // Abaikan jika OS spooler tidak mengizinkan baca antrean
    }

    return {
        ...job,
        osSpoolerStatus
    };
}

// 4. Lihat daftar semua job terakhir
function getAllJobs() {
    return Array.from(jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
}

module.exports = {
    enqueuePrintJob,
    getJobStatus,
    getAllJobs
};
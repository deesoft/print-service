const { createApp, ref, onMounted, reactive, computed } = Vue;

const htmlTemplate = `<!DOCTYPE html>
<html>
<head>
  <style>
    @page { size: A4; margin: 15mm; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #222; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #333; padding-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #ccc; padding: 8px; }
    th { background: #f1f5f9; text-align: left; }
    .right { text-align: right; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h2 style="margin:0;">TOKO CAK MUNIR</h2>
      <small>Jl. Bukit Damai No. 123, Gresik</small>
    </div>
    <div class="right">
      <strong>INVOICE #INV-${moment().format('YYYYMMDD')}-001</strong><br>
      <small>Tanggal: ${moment().format('DD/MM/YYYY HH:mm')}</small>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Nama Barang</th>
        <th class="right">Qty</th>
        <th class="right">Harga</th>
        <th class="right">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Kertas HVS A4 80gr</td>
        <td class="right">5</td>
        <td class="right">Rp 55.000</td>
        <td class="right">Rp 275.000</td>
      </tr>
      <tr>
        <td>Tinta Printer Black 100ml</td>
        <td class="right">2</td>
        <td class="right">Rp 45.000</td>
        <td class="right">Rp 90.000</td>
      </tr>
    </tbody>
    <tfoot>
      <tr>
        <th colspan="3" class="right">GRAND TOTAL</th>
        <th class="right">Rp 365.000</th>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;
function buildTestPrintContent() {
    const ESC = '\x1B';
    const RESET = `${ESC}@`;
    const BOLD_ON = `${ESC}E`;
    const BOLD_OFF = `${ESC}F`;
    const ALIGN_LEFT = `${ESC}a\x00`;
    const ALIGN_CENTER = `${ESC}a\x01`;
    const CONDENSED_ON = '\x0F';
    const CONDENSED_OFF = '\x12';
    const FORM_FEED = '\x0C';

    const formatBaris = (nama, qty, harga, total) => {
        return (
            nama.padEnd(28, ' ').slice(0, 28) +
            String(qty).padStart(4, ' ') +
            String(harga).padStart(10, ' ') +
            String(total).padStart(12, ' ')
        );
    };

    const lines = [
        RESET,
        ALIGN_CENTER,
        `${BOLD_ON}TOKO CAK MUNIR${BOLD_OFF}`,
        'Jl. Bukit Damai No. 123, Gresik',
        ALIGN_LEFT,
        '================================================',
        `No. Nota : TRX-${moment().format('YYYYMMDD')}-001`,
        `Tanggal  : ${moment().format('DD/MM/YYYY HH:mm')}`,
        '------------------------------------------------',
        CONDENSED_ON,
        formatBaris('NAMA BARANG', 'QTY', 'HARGA', 'SUBTOTAL'),
        '------------------------------------------------------',
        formatBaris('Kertas Continuous 3 Ply', 2, '85.000', '170.000'),
        formatBaris('Ribbon Cartridge LX-310', 1, '45.000', '45.000'),
        formatBaris('Tinta Refill Black 100ml', 3, '25.000', '75.000'),
        CONDENSED_OFF,
        '------------------------------------------------',
        `${BOLD_ON}GRAND TOTAL : Rp 290.000${BOLD_OFF}`,
        '================================================',
        ALIGN_CENTER,
        'Terima Kasih Atas Kunjungan Anda',
        ALIGN_LEFT,
        '',
        '',
        FORM_FEED,
    ];
    return lines.join('\r\n');
}
createApp({
    setup() {
        const socket = io();

        const STATUS_COLORS = {
            queued: 'secondary',
            printing: 'info',
            completed: 'success',
            failed: 'danger'
        };

        const printers = ref([]);
        const defaultPrinter = ref('');
        const alerts = ref([]);
        const jobsMap = reactive(new Map());
        const jobList = computed(() => {
            return Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt)
                .map(job => ({
                    id: job.jobId,
                    name: job.jobName,
                    printer: job.printerName,
                    status: job.status,
                    updatedAt: moment(new Date(job.updatedAt)).format('HH:mm:ss'),
                    color: STATUS_COLORS[job.status] || 'secondary',
                    error: job.error || null
                }));
        });

        function addAlert(message, type = 'info', duration = 5000) {    
            const alert = { message, type };
            alerts.value.push(alert);
            setTimeout(() => {
                alerts.value.splice(alerts.value.indexOf(alert), 1);
            }, duration);
        }

        socket.on('initial-jobs', (jobs) => {
            jobs.forEach(job => {
                jobsMap.set(job.jobId, job);
            });
        });

        socket.on('all-printers', data => {
            printers.value = data;
        });
        socket.on('default-printer-changed', data => {
            defaultPrinter.value = data;
        });
        socket.on('print:event', (event, job) => {
            console.log(`Event: ${event}, Job ID: ${job.jobId}, Status: ${job.status}`);
            if (event === 'jobCleared') {
                jobsMap.delete(job.jobId);
            } else if(job && job.jobId) {
                jobsMap.set(job.jobId, job);
            }
        });
        const EVENTS = ['jobQueued', 'jobPrinting', 'jobCompleted', 'jobFailed', 'jobCleared'];
        EVENTS.forEach(event => {
            socket.on(event, (job) => {
                console.log(`XXX Event: ${event}, Job ID: ${job.jobId}, Status: ${job.status}`);
                if (event === 'jobCleared') {
                    jobsMap.delete(job.jobId);
                } else if(job && job.jobId) {
                    jobsMap.set(job.jobId, job);
                }
            });
        });

        // Simpan default printer
        const defaultPrinterChanged = () => {
            if (defaultPrinter.value) {
                socket.emit('set-default-printer', defaultPrinter.value);
            }
        };

        const testRawPrint = async () => {
            const jobName = `Raw-Print-${moment().format('YYYYMMDD-HHmmss')}`;
            try {
                const response = await fetch('/print', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        content: buildTestPrintContent(),
                        jobName
                    })
                });

                const result = await response.json();
                if (result.success) {
                    addAlert(`Perintah cetak berhasil dikirim ke antrean printer. Job ID: ${result.job.jobId}`, 'success');
                } else {
                    addAlert(`Gagal mencetak dokumen: ${result.message}`, 'danger');
                }
            } catch (error) {
                addAlert(`Terjadi kesalahan saat mengirim perintah cetak: ${error.message}`, 'danger');
            }
        };

        const testHtmlPrint = async () => {
            const jobName = `HTML-Print-${moment().format('YYYYMMDD-HHmmss')}`;
            try {
                const response = await fetch('/print', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        content: htmlTemplate,
                        type: 'html',
                        jobName
                    })
                });

                const result = await response.json();
                if (result.success) {
                    addAlert(`Perintah cetak berhasil dikirim ke antrean printer. Job ID: ${result.job.jobId}`, 'success');
                } else {
                    addAlert(`Gagal mencetak dokumen: ${result.message}`, 'danger');
                }
            } catch (error) {
                addAlert(`Terjadi kesalahan saat mengirim perintah cetak: ${error.message}`, 'danger');
            }
        };

        return {
            printers,
            defaultPrinter,
            jobList,
            alerts,
            defaultPrinterChanged,
            testRawPrint,
            testHtmlPrint
        };
    }
}).mount('#app');
const { createApp, ref, onMounted, reactive, computed } = Vue;

createApp({
    setup() {
        const socket = io();

        const printers = ref([]);
        const defaultPrinter = ref('');
        const jobsMap = reactive(new Map());
        const jobList = computed(() => {
            return Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt)
                .map(job => `${new Date(job.createdAt).toLocaleString()}: ${job.jobName} (Printer: ${job.printerName}) [${job.status.toUpperCase()}]...`)
                .join('\n');
        });

        socket.on('initial-jobs', (jobs) => {
            jobs.forEach(job => {
                jobsMap.set(job.id, job);
            });
        });

        socket.on('all-printers', data => {
            printers.value = data;
        });
        socket.on('default-printer-changed', data => {
            defaultPrinter.value = data;
        });

        const EVENTS = ['jobCompleted', 'jobFailed', 'jobQueued', 'jobPrinting'];
        EVENTS.forEach(event => {
            socket.on(event, job => {
                console.log(`Received event: ${event} for job ID: ${job.id}`);
                jobsMap.set(job.id, job);
            });
        });
        socket.on('jobCleared', job => jobsMap.delete(job.id));

        // Simpan default printer
        const defaultPrinterChanged = () => {
            if (defaultPrinter.value) {
                socket.emit('set-default-printer', defaultPrinter.value);
            }
        };

        const testPrint = async () => {
            const testContent = '=== TEST PRINT ===\n\nIni adalah percobaan cetak.\n\nTerima kasih.\n\n==================\n';
            const jobName = `Test Print - ${new Date().toLocaleString()}`;

            try {
                const response = await fetch('/print', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        content: testContent,
                        jobName
                    })
                });

                const result = await response.json();
                if (result.success) {
                    alert('Perintah cetak berhasil dikirim ke antrean printer.');
                } else {
                    alert(`Gagal mencetak dokumen: ${result.message}`);
                }
            } catch (error) {
                alert(`Terjadi kesalahan saat mengirim perintah cetak: ${error.message}`);
            }
        };

        return {
            printers,
            defaultPrinter,
            jobList,
            defaultPrinterChanged,
            testPrint,
        };
    }
}).mount('#app');
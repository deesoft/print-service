const {Server} = require("socket.io");
const {setDefaultPrinter, getDefaultPrinter} = require("./config");
const {getAllJobs} = require("./printQueue");
const {getAllPrinters} = require("@printers/printers");
const eventEmitter = require('./emiter');

function startSocketServer(httpServer) {
    const io = new Server(httpServer, {
        cors: {origin: "*"},
    });

    io.on("connection", (socket) => {
        socket.on("set-default-printer", (printerName) => {
            const newPrinter = setDefaultPrinter(printerName);
            io.volatile.emit("default-printer-changed", newPrinter);
        });

        getAllPrinters().then(printers => {
            socket.emit("all-printers", printers.map(p => ({ name: p.name, driverName: p.driverName, portName: p.portName })));
        });
        socket.emit("initial-jobs", getAllJobs());
        socket.emit("default-printer-changed", getDefaultPrinter());
    });
    
    eventEmitter.on('print:event', (event, job) => {
        io.volatile.emit(event, job);
        io.volatile.emit('print:event', event, job);
    });

    return io;
}

module.exports = { startSocketServer };
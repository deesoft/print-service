Install nodejs jika belum ada

Install pm2
```
> npm install -g pm2
```

Clone atau download repo ini
```
> git clone https://github.com/deesoft/print-service.git
> cd print-service
> npm ci
```

Kemudian jalankan
```
> pm2 start index.js --name "print-service"
> pm2 save
```

Masukkan ke Folder Startup Windows. 
1. Tekan tombol Win + R pada keyboard untuk membuka jendela Run.
2. Ketik shell:startup lalu tekan Enter (ini akan membuka folder Startup Windows).
3. Salin file start-service.bat, lalu klik kanan di dalam folder Startup dan pilih Paste shortcut.
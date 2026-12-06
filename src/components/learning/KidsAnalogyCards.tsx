import React from 'react';
import { Lightbulb, Layers, CheckCircle2, Code2 } from 'lucide-react';

interface ConceptData {
  summary: string;
  analogyTitle: string;
  analogy: string;
  keyPoints: string[];
  pattern: Array<{ label: string; code: string }>;
}

const FUNDAMENTAL_CONCEPTS: ConceptData[] = [
  {
    summary: 'Menampilkan teks dan angka ke layar terminal agar kita bisa melihat apa yang sedang dikerjakan program.',
    analogyTitle: 'Seperti papan pengumuman',
    analogy: 'Bayangkan print() seperti papan informasi di robot. Apa pun teks di dalam tanda kutip akan langsung ditampilkan ke layar sehingga kamu tahu program berjalan dengan benar.',
    keyPoints: [
      'Teks selalu ditulis di dalam tanda kutip ("..."), sedangkan angka boleh langsung ditulis.',
      'Baris yang diawali tanda pagar (#) adalah catatan untuk manusia dan tidak dijalankan komputer.',
      'Program membaca dan menjalankan perintah berurutan dari baris paling atas ke bawah.',
    ],
    pattern: [
      { label: 'Cetak teks', code: 'print("Halo RoboLab")' },
      { label: 'Cetak angka', code: 'print(2026)' },
      { label: 'Catatan', code: '# Ini tidak dijalankan' },
    ],
  },
  {
    summary: 'Menyimpan data sementara (teks, angka, atau status benar/salah) agar mudah dipakai berulang kali.',
    analogyTitle: 'Seperti wadah penyimpanan berlabel',
    analogy: 'Variabel adalah wadah yang kamu beri nama. Kamu bisa menaruh nama robot, level baterai, atau status sensor di dalamnya, lalu mengubah isinya kapan saja dibutuhkan.',
    keyPoints: [
      'Teks disebut str ("Rover"), bilangan bulat disebut int (100), dan desimal disebut float (3.5).',
      'Status ya/tidak disebut bool dan hanya memiliki dua nilai: True atau False.',
      'Gunakan nama variabel yang jelas tanpa spasi, misalnya kecepatan_motor.',
    ],
    pattern: [
      { label: 'Teks (str)', code: 'nama = "Rover"' },
      { label: 'Angka (int)', code: 'baterai = 100' },
      { label: 'Status (bool)', code: 'aktif = True' },
    ],
  },
  {
    summary: 'Menggabungkan kata, memformat kalimat dengan nilai variabel, dan menghitung panjang teks.',
    analogyTitle: 'Seperti menyusun potongan kata',
    analogy: 'String bisa disambung dengan tanda tambah (+), atau disisipkan variabel secara rapi menggunakan f-string supaya pesan status robot lebih enak dibaca.',
    keyPoints: [
      'Tanda + menggabungkan dua teks secara langsung; tambahkan spasi " " bila perlu.',
      'f-string (f"Suhu: {suhu} C") adalah cara paling rapi menggabungkan teks dan angka.',
      'Fungsi len(teks) menghitung jumlah huruf di dalam sebuah kalimat.',
    ],
    pattern: [
      { label: 'Gabung teks', code: '"Robo" + "Lab"' },
      { label: 'f-string', code: 'f"Baterai: {baterai}%"' },
      { label: 'Panjang teks', code: 'len("Robot")' },
    ],
  },
  {
    summary: 'Membuat program mampu mengambil keputusan berbeda berdasarkan kondisi tertentu.',
    analogyTitle: 'Seperti persimpangan jalan dengan rambu',
    analogy: 'Perintah if, elif, dan else membantu robot memilih tindakan. Misalnya: jika baterai rendah maka berhenti mengisi daya, jika cukup maka terus melaju.',
    keyPoints: [
      'Syarat setelah if harus menghasilkan benar (True) atau salah (False).',
      'Perhatikan spasi menjorok ke dalam (indentasi) setelah tanda titik dua (:).',
      'Gunakan == untuk membandingkan kesamaan, bukan = (yang dipakai untuk menyimpan nilai).',
    ],
    pattern: [
      { label: 'Syarat utama', code: 'if baterai > 20:' },
      { label: 'Syarat lain', code: 'elif baterai > 10:' },
      { label: 'Pilihan akhir', code: 'else:' },
    ],
  },
  {
    summary: 'Mengulang perintah yang sama secara otomatis tanpa harus mengetiknya berkali-kali.',
    analogyTitle: 'Seperti daftar tugas yang diulang teratur',
    analogy: 'Daripada menulis perintah kedip lampu 10 kali, cukup gunakan perulangan for untuk jumlah putaran pasti, atau while untuk terus berulang selama syarat terpenuhi.',
    keyPoints: [
      'for i in range(5) akan mengulang kode sebanyak 5 kali (mulai dari angka 0 sampai 4).',
      'while kondisi: akan terus berjalan sampai kondisinya berubah menjadi False.',
      'Pastikan kondisi while bisa berhenti agar program tidak macet selamanya.',
    ],
    pattern: [
      { label: 'Ulang 5 kali', code: 'for i in range(5):' },
      { label: 'Selama benar', code: 'while aktif:' },
      { label: 'Keluar loop', code: 'break' },
    ],
  },
  {
    summary: 'Membungkus sekumpulan perintah ke dalam satu nama fungsi agar rapi dan bisa dipanggil ulang.',
    analogyTitle: 'Seperti resep atau tombol pintas',
    analogy: 'Sekali kamu membuat resep fungsi hitung_jarak(), kamu bisa memanggilnya berkali-kali dengan angka masukan berbeda tanpa menulis ulang rumusnya.',
    keyPoints: [
      'Gunakan kata kunci def untuk mendefinisikan fungsi baru.',
      'Data yang dimasukkan di dalam kurung disebut parameter.',
      'Kata kunci return mengirimkan hasil perhitungan kembali ke pemanggilnya.',
    ],
    pattern: [
      { label: 'Buat fungsi', code: 'def sapa(nama):' },
      { label: 'Kirim hasil', code: 'return f"Halo {nama}"' },
      { label: 'Panggil', code: 'sapa("Budi")' },
    ],
  },
  {
    summary: 'Mengelompokkan data dan perilaku ke dalam cetak biru (Class) untuk membuat banyak objek.',
    analogyTitle: 'Seperti cetak biru desain mobil',
    analogy: 'Satu cetak biru (Class) bisa dipakai untuk membuat banyak mobil nyata (Object) dengan warna dan kecepatan berbeda, namun memiliki fitur dasar yang sama.',
    keyPoints: [
      'Class adalah pola rancangannya; Object adalah benda nyata yang dibuat dari pola itu.',
      'Fungsi __init__ berjalan otomatis saat objek baru pertama kali dibuat.',
      'Kata kunci self merujuk pada data milik objek itu sendiri.',
    ],
    pattern: [
      { label: 'Cetak biru', code: 'class Robot:' },
      { label: 'Inisialisasi', code: 'def __init__(self, nama):' },
      { label: 'Buat objek', code: 'r1 = Robot("Alpha")' },
    ],
  },
  {
    summary: 'Membuat class baru yang mewarisi fitur dari class induk lalu menambahkan kemampuan khusus.',
    analogyTitle: 'Seperti keluarga kendaraan',
    analogy: 'Jika class induk adalah Kendaraan (bisa maju dan berhenti), maka class anak Drone mewarisi kemampuan dasar tersebut sekaligus menambah fitur terbang.',
    keyPoints: [
      'Tuliskan nama class induk di dalam tanda kurung saat membuat class anak.',
      'Pewarisan (Inheritance) mencegah penulisan ulang kode yang sama.',
      'Class anak boleh memperbarui (override) perilaku metode dari induknya.',
    ],
    pattern: [
      { label: 'Warisi induk', code: 'class Drone(Robot):' },
      { label: 'Panggil induk', code: 'super().__init__(nama)' },
      { label: 'Fitur baru', code: 'def terbang(self):' },
    ],
  },
];

const MICROPYTHON_CONCEPTS: ConceptData[] = [
  {
    summary: 'Menyalakan dan mematikan pin digital ESP32 secara bergantian untuk mengendalikan LED.',
    analogyTitle: 'Seperti sakelar lampu ruangan',
    analogy: 'Pin digital hanya mengenal dua keadaan: menyala (1 / 3.3V) atau padam (0 / 0V). Dengan memberi jeda time.sleep(), lampu berkedip sesuai irama yang kamu tentukan.',
    keyPoints: [
      'GPIO2 umumnya juga terhubung ke LED indikator kecil di papan ESP32.',
      'Selalu pasang resistor 220Ω seri dengan LED eksternal agar LED tidak cepat rusak.',
      'Nilai 1 berarti HIGH (ada tegangan 3.3V) dan 0 berarti LOW (0V).',
    ],
    pattern: [
      { label: 'Atur pin', code: 'led = Pin(2, Pin.OUT)' },
      { label: 'Nyalakan', code: 'led.value(1)' },
      { label: 'Jeda 1 dtk', code: 'time.sleep(1)' },
    ],
  },
  {
    summary: 'Mengatur tingkat kecerahan LED atau kecepatan motor menggunakan sinyal PWM.',
    analogyTitle: 'Seperti sakelar dimmer lampu tidur',
    analogy: 'PWM menyalakan dan mematikan pin sangat cepat (ribuan kali per detik). Semakin lama waktu menyalanya (duty cycle), semakin terang mata kita melihat LED bersinar.',
    keyPoints: [
      'Frekuensi 1000 Hz membuat kedipan terlalu cepat bagi mata sehingga tampak mulus.',
      'Nilai duty di ESP32 berkisar dari 0 (padam) hingga 1023 (terang penuh).',
      'Teknik yang sama dipakai untuk mengatur kecepatan putaran motor DC.',
    ],
    pattern: [
      { label: 'Aktifkan PWM', code: 'pwm = PWM(Pin(2), freq=1000)' },
      { label: 'Redup (20%)', code: 'pwm.duty(200)' },
      { label: 'Penuh (100%)', code: 'pwm.duty(1023)' },
    ],
  },
  {
    summary: 'Membaca sinyal analog (tegangan berubah mulus) dari potensiometer atau sensor cahaya.',
    analogyTitle: 'Seperti pengukur volume atau keran air',
    analogy: 'Berbeda dengan tombol yang hanya ON/OFF, pin ADC bisa membaca posisi di antara keduanya—dari 0 hingga 4095—sesuai besar putaran knop potensiometer.',
    keyPoints: [
      'Gunakan pin 3V3 (bukan 5V) untuk sensor analog di ESP32 agar aman bagi chip.',
      'Pin GPIO34–GPIO39 sangat cocok sebagai input ADC khusus.',
      'Atur atten(ADC.ATTN_11DB) agar rentang pembacaan penuh 0 hingga 3.3 Volt.',
    ],
    pattern: [
      { label: 'Siapkan ADC', code: 'pot = ADC(Pin(34))' },
      { label: 'Rentang 3.3V', code: 'pot.atten(ADC.ATTN_11DB)' },
      { label: 'Baca nilai', code: 'nilai = pot.read()' },
    ],
  },
  {
    summary: 'Menampilkan teks dan informasi sensor pada layar mini OLED 128×64 lewat 2 kabel I2C.',
    analogyTitle: 'Seperti layar dashboard mini untuk robot',
    analogy: 'Dengan protokol I2C, ESP32 cukup memakai dua jalur sinyal—SDA untuk mengirim data huruf dan SCL untuk menyamakan tempo—guna menggambar teks di layar OLED.',
    keyPoints: [
      'Pin I2C standar di ESP32 adalah GPIO21 (SDA) dan GPIO22 (SCL).',
      'Teks yang ditulis dengan oled.text() baru tampil setelah oled.show() dipanggil.',
      'Panggil oled.fill(0) untuk membersihkan layar sebelum menggambar tampilan baru.',
    ],
    pattern: [
      { label: 'Bus I2C', code: 'i2c = I2C(0, scl=Pin(22), sda=Pin(21))' },
      { label: 'Tulis teks', code: 'oled.text("Halo!", 0, 0)' },
      { label: 'Tampilkan', code: 'oled.show()' },
    ],
  },
  {
    summary: 'Mengukur jarak benda di depan robot memakai pantulan gelombang suara ultrasonik HC-SR04.',
    analogyTitle: 'Seperti cara kerja sonar kelelawar',
    analogy: 'Sensor menembakkan suara tak terdengar dari pin TRIG, lalu mengukur berapa lama gema pantulannya kembali ke pin ECHO. Semakin lama pantulannya, semakin jauh bendanya.',
    keyPoints: [
      'Jarak dalam sentimeter dihitung dari waktu pantul dibagi 58 (pulang-pergi).',
      'Pin VCC HC-SR04 butuh 5V (VIN), sedangkan sinyal ECHO sebaiknya diturunkan ke 3.3V.',
      'Sangat umum dipakai pada robot penghindar halangan atau pengukur tinggi air.',
    ],
    pattern: [
      { label: 'Picu sonar', code: 'trig.value(1); time.sleep_us(10); trig.value(0)' },
      { label: 'Ukur gema', code: 'durasi = time_pulse_us(echo, 1)' },
      { label: 'Hitung cm', code: 'jarak = durasi / 58.0' },
    ],
  },
  {
    summary: 'Menjalankan beberapa pekerjaan sekaligus tanpa saling menunggu menggunakan uasyncio.',
    analogyTitle: 'Seperti koki yang memasak dua menu bersamaan',
    analogy: 'Saat air sedang mendidih (await sleep), koki tidak berdiri diam—ia memotong sayur. Begitu pula uasyncio: saat LED 1 menunggu jeda, ESP32 langsung mengurus LED 2.',
    keyPoints: [
      'Gunakan async def untuk membuat tugas yang bisa berbagi waktu CPU.',
      'Selalu pakai await uasyncio.sleep(), bukan time.sleep() biasa yang membekukan sistem.',
      'Cocok saat robot harus membaca sensor, memutar motor, dan melayani Wi-Fi sekaligus.',
    ],
    pattern: [
      { label: 'Tugas asinkron', code: 'async def tugas_led():' },
      { label: 'Jeda non-blok', code: 'await asyncio.sleep(0.2)' },
      { label: 'Jalankan', code: 'asyncio.create_task(tugas_led())' },
    ],
  },
  {
    summary: 'Menjadikan ESP32 sebagai server web mini agar lampu atau sensor bisa dikendalikan dari browser.',
    analogyTitle: 'Seperti membuka halaman kendali lewat Wi-Fi',
    analogy: 'Setelah terhubung ke Wi-Fi, ESP32 mendapat alamat IP. Saat kamu membuka alamat tersebut di HP atau laptop, ESP32 mengirim tombol HTML dan mengeksekusi klikmu.',
    keyPoints: [
      'Pastikan ESP32 dan HP/laptop berada pada jaringan Wi-Fi 2.4 GHz yang sama.',
      'Server mendengarkan permintaan HTTP di port standar 80.',
      'Periksa alamat IP ESP32 di terminal setelah koneksi Wi-Fi berhasil.',
    ],
    pattern: [
      { label: 'Koneksi Wi-Fi', code: 'wlan.connect("SSID", "SANDI")' },
      { label: 'Buka port 80', code: 's.bind(("", 80)); s.listen(5)' },
      { label: 'Kirim HTML', code: 'conn.send(halaman_html)' },
    ],
  },
  {
    summary: 'Menjaga gerakan atau sudut robot tetap stabil dan tepat sasaran menggunakan algoritma PID.',
    analogyTitle: 'Seperti cara tangan menyetir mobil tetap di jalur',
    analogy: 'PID terus membandingkan posisi sekarang dengan target. Jika jauh ia mendorong lebih kuat (P), mengoreksi sisa selisih kecil (I), dan mengerem halus sebelum kelewatan (D).',
    keyPoints: [
      'Error adalah selisih antara target (Setpoint) dan pembacaan sensor saat ini.',
      'Kp mengatur kecepatan respons, Ki menghilangkan sisa error, Kd meredam getaran.',
      'Mulailah menyetel Kp dulu sambil menjaga Ki dan Kd di angka nol.',
    ],
    pattern: [
      { label: 'Hitung selisih', code: 'error = target - posisi' },
      { label: 'Keluaran PID', code: 'out = Kp*error + Ki*integ + Kd*deriv' },
      { label: 'Kirim aktuator', code: 'set_motor_pwm(out)' },
    ],
  },
  {
    summary: 'Mengirim dan menerima data secara langsung dua arah tanpa perlu memuat ulang halaman.',
    analogyTitle: 'Seperti sambungan telepon yang terus terbuka',
    analogy: 'Berbeda dengan web biasa yang harus klik muat ulang, WebSocket membuka jalur komunikasi dua arah yang selalu aktif sehingga data sensor mengalir seketika.',
    keyPoints: [
      'Cocok untuk dashboard pemantau sensor secara real-time dan kendali robot jarak jauh.',
      'Format JSON sering dipakai agar data suhu, status LED, dan perintah mudah dibaca.',
      'Sertakan logika sambung ulang otomatis jika sinyal Wi-Fi sempat terputus.',
    ],
    pattern: [
      { label: 'Kirim JSON', code: 'ws.send(\'{"led": 1}\')' },
      { label: 'Terima pesan', code: 'pesan = ws.recv()' },
      { label: 'Alamat WS', code: 'ws://192.168.1.10/ws' },
    ],
  },
  {
    summary: 'Menghubungkan perangkat ESP32 dengan kecerdasan buatan Gemini agar merespons perintah bahasa alami.',
    analogyTitle: 'Seperti asisten suara pribadi untuk perangkat IoT',
    analogy: 'Kamu cukup berbicara dalam bahasa sehari-hari ("nyalakan lampu kamar"). Gemini AI memahami maksud kalimatmu lalu menerjemahkannya menjadi perintah singkat ke ESP32.',
    keyPoints: [
      'AI mengubah kalimat bebas manusia menjadi perintah terstruktur seperti LED_ON atau LED_OFF.',
      'Jaga kerahasiaan API Key—jangan membagikannya di repositori publik.',
      'Pastikan perangkat memiliki perilaku aman bila koneksi internet terputus.',
    ],
    pattern: [
      { label: 'Kirim prompt', code: 'prompt = "Nyalakan lampu"' },
      { label: 'Baca aksi AI', code: 'if "LED_ON" in respons:' },
      { label: 'Gerakkan pin', code: 'led.value(1)' },
    ],
  },
  {
    summary: 'Menangkap suara langsung dari mikrofon digital I2S INMP441 menggunakan ESP32.',
    analogyTitle: 'Seperti telinga digital berketelitian tinggi',
    analogy: 'Mikrofon I2S mengubah getaran suara langsung menjadi angka digital di dalam modulnya, sehingga lebih bersih dari gangguan noise dibanding mikrofon analog biasa.',
    keyPoints: [
      'Pin VDD INMP441 wajib disambungkan ke 3.3V (bukan 5V).',
      'Tiga jalur utama I2S adalah SCK (clock), WS (pemilih kanal), dan SD (data suara).',
      'Sambungkan pin L/R ke GND untuk memilih kanal kiri (Mono Left).',
    ],
    pattern: [
      { label: 'Inisialisasi I2S', code: 'I2S(0, sck=Pin(14), ws=Pin(15), sd=Pin(32))' },
      { label: 'Rekam buffer', code: 'audio_in.readinto(buf)' },
      { label: 'Cek tombol', code: 'if boot_btn.value() == 0:' },
    ],
  },
];

const HARDWARE_CONCEPTS: ConceptData[] = [
  {
    summary: 'Mengenali fungsi setiap zona pin pada papan Arduino Uno sebelum mulai merakit rangkaian.',
    analogyTitle: 'Seperti peta bagian pada papan kendali',
    analogy: 'Arduino Uno terbagi menjadi tiga area utama: jalur daya (5V, 3.3V, GND) sebagai sumber listrik, pin Digital (D0–D13) untuk sakelar ON/OFF, dan pin Analog (A0–A5) untuk membaca sensor.',
    keyPoints: [
      'Pin D13 sudah tersambung langsung ke lampu kecil bertanda "L" di papan Arduino.',
      'Semua komponen dan sensor wajib terhubung ke pin GND (Ground) yang sama.',
      'Hindari memakai D0 dan D1 untuk sensor bila kamu sedang menggunakan Serial Monitor.',
    ],
    pattern: [
      { label: 'Atur arah pin', code: 'pinMode(13, OUTPUT);' },
      { label: 'Nyalakan LED L', code: 'digitalWrite(13, HIGH);' },
      { label: 'Jeda 1 detik', code: 'delay(1000);' },
    ],
  },
  {
    summary: 'Mengendalikan lampu LED atau aktuator dengan mengalirkan tegangan 5V (HIGH) dan 0V (LOW).',
    analogyTitle: 'Seperti sakelar listrik yang dikendalikan program',
    analogy: 'Perintah digitalWrite(pin, HIGH) menyambungkan aliran 5V agar lampu menyala, sedangkan LOW memutusnya. Resistor 220Ω berperan menahan arus agar LED tidak kelebihan daya.',
    keyPoints: [
      'Kaki panjang LED adalah Anoda (+) dan kaki pendeknya adalah Katoda (−) menuju GND.',
      'Gunakan resistor 220Ω–330Ω secara seri dengan setiap LED agar arus aman (~15 mA).',
      'Selalu panggil pinMode(pin, OUTPUT) di dalam setup() terlebih dahulu.',
    ],
    pattern: [
      { label: 'Mode keluar', code: 'pinMode(8, OUTPUT);' },
      { label: 'Beri 5V', code: 'digitalWrite(8, HIGH);' },
      { label: 'Putus (0V)', code: 'digitalWrite(8, LOW);' },
    ],
  },
  {
    summary: 'Membaca tombol tekan dengan stabil menggunakan fitur resistor internal INPUT_PULLUP.',
    analogyTitle: 'Seperti pegas yang menjaga tombol tidak menggantung',
    analogy: 'Tanpa pull-up, pin tombol yang dilepas mudah menangkap gangguan listrik di udara sehingga nilainya berubah acak. INPUT_PULLUP menjaga nilai tetap HIGH saat dilepas dan LOW saat ditekan.',
    keyPoints: [
      'Dengan INPUT_PULLUP, kamu tidak perlu memasang resistor eksternal tambahan untuk tombol.',
      'Logikanya bersifat terbalik (Active-LOW): ditekan = LOW (0), dilepas = HIGH (1).',
      'Pasang satu sisi tombol ke pin D2 dan sisi seberangnya langsung ke GND.',
    ],
    pattern: [
      { label: 'Aktifkan pull-up', code: 'pinMode(2, INPUT_PULLUP);' },
      { label: 'Baca tombol', code: 'int s = digitalRead(2);' },
      { label: 'Cek ditekan', code: 'if (s == LOW) { ... }' },
    ],
  },
  {
    summary: 'Membaca perubahan tegangan analog 0–5V dari potensiometer menjadi angka 0–1023.',
    analogyTitle: 'Seperti mistar ukur digital untuk tegangan listrik',
    analogy: 'Pin analog A0–A5 memiliki pengubah ADC 10-bit yang membagi tegangan 0 sampai 5 Volt menjadi 1.024 langkah angka halus—sempurna untuk membaca putaran knop, cahaya, atau suhu.',
    keyPoints: [
      'Tegangan 0V terbaca sebagai 0, 2.5V sekitar 512, dan 5V terbaca sebagai 1023.',
      'Kaki kiri dan kanan potensiometer masuk ke 5V dan GND; kaki tengah selalu ke pin A0.',
      'Gunakan rumus (nilai / 1023.0) * 5.0 jika ingin menampilkan dalam satuan Volt.',
    ],
    pattern: [
      { label: 'Baca pin A0', code: 'int val = analogRead(A0);' },
      { label: 'Ubah ke Volt', code: 'float v = val * (5.0 / 1023.0);' },
      { label: 'Kirim serial', code: 'Serial.println(val);' },
    ],
  },
  {
    summary: 'Mengatur terang-redup LED atau kecepatan motor menggunakan sinyal PWM pada pin bertanda ~.',
    analogyTitle: 'Seperti mengatur bukaan tirai jendela',
    analogy: 'Arduino membuat kesan tegangan menengah dengan mengedipkan 5V sangat cepat. Semakin besar nilai analogWrite (0–255), semakin lama lampu menyala dalam tiap siklus sehingga tampak lebih terang.',
    keyPoints: [
      'Pada Arduino Uno, PWM hanya tersedia di pin bertanda tilde (~): D3, D5, D6, D9, D10, dan D11.',
      'Rentang nilai analogWrite() adalah 0 (mati total) sampai 255 (terang maksimal).',
      'Jika membaca dari potensiometer (0–1023), gunakan map(val, 0, 1023, 0, 255).',
    ],
    pattern: [
      { label: 'Redup (25%)', code: 'analogWrite(9, 64);' },
      { label: 'Sedang (50%)', code: 'analogWrite(9, 128);' },
      { label: 'Terang (100%)', code: 'analogWrite(9, 255);' },
    ],
  },
  {
    summary: 'Mengirim data sensor dari Arduino ke komputer secara langsung lewat Serial Monitor.',
    analogyTitle: 'Seperti radio komunikasi dua arah lewat kabel USB',
    analogy: 'Karena Arduino tidak punya layar sendiri, Serial Monitor di komputer menjadi jendela untuk melihat nilai sensor, status tombol, dan pesan pengecekan program.',
    keyPoints: [
      'Kecepatan baud rate di kode (Serial.begin(9600)) harus sama dengan pengaturan Serial Monitor.',
      'Serial.print() menulis di baris yang sama; Serial.println() otomatis pindah ke baris baru.',
      'Jangan menghubungkan kabel sensor ke D0/D1 saat menggunakan Serial Monitor.',
    ],
    pattern: [
      { label: 'Mulai serial', code: 'Serial.begin(9600);' },
      { label: 'Kirim teks', code: 'Serial.print("Nilai: ");' },
      { label: 'Baris baru', code: 'Serial.println(nilai);' },
    ],
  },
  {
    summary: 'Menghubungkan layar LCD 16×2 dan banyak sensor hanya dengan 2 kabel bus I2C.',
    analogyTitle: 'Seperti satu jalan dengan banyak alamat rumah',
    analogy: 'Protokol I2C memungkinkan Arduino berbicara dengan layar LCD, jam RTC, dan sensor lain lewat dua kabel yang sama (SDA & SCL), karena tiap modul punya alamat unik seperti 0x27.',
    keyPoints: [
      'Pada Arduino Uno, jalur I2C berada di pin A4 (SDA / Data) dan A5 (SCL / Clock).',
      'Jika layar menyala tapi huruf tidak terlihat, putar trimpot biru di belakang modul LCD.',
      'Alamat I2C LCD 16×2 yang paling umum adalah 0x27 atau 0x3F.',
    ],
    pattern: [
      { label: 'Mulai LCD', code: 'lcd.init(); lcd.backlight();' },
      { label: 'Atur posisi', code: 'lcd.setCursor(0, 0);' },
      { label: 'Tulis pesan', code: 'lcd.print("Halo RoboLab");' },
    ],
  },
  {
    summary: 'Mendeteksi tombol atau pulsa sensor seketika tanpa terhambat oleh perintah delay().',
    analogyTitle: 'Seperti bel pintu darurat yang langsung memanggil perhatian',
    analogy: 'Pada program biasa, Arduino harus selesai menunggu delay() dulu sebelum mengecek tombol. Dengan Hardware Interrupt, penekanan tombol di D2 langsung menghentikan sementara tugas lain untuk segera ditangani.',
    keyPoints: [
      'Pada Arduino Uno, interupsi eksternal tersedia khusus di pin D2 (INT0) dan D3 (INT1).',
      'Variabel yang diubah di dalam fungsi interupsi (ISR) wajib diawali kata kunci volatile.',
      'Buat fungsi ISR sesingkat mungkin—jangan menaruh delay() atau Serial.println() di dalamnya.',
    ],
    pattern: [
      { label: 'Variabel aman', code: 'volatile int hitung = 0;' },
      { label: 'Pasang ISR', code: 'attachInterrupt(digitalPinToInterrupt(2), isr, FALLING);' },
      { label: 'Fungsi ISR', code: 'void isr() { hitung++; }' },
    ],
  },
];

interface KidsAnalogyProps {
  category: 'fundamental' | 'micropython' | 'hardware';
  lessonIndex: number;
  themeMode: 'light' | 'dark';
}

export const KidsAnalogyCard: React.FC<KidsAnalogyProps> = ({ category, lessonIndex, themeMode }) => {
  const isLight = themeMode === 'light';
  const list =
    category === 'fundamental'
      ? FUNDAMENTAL_CONCEPTS
      : category === 'micropython'
      ? MICROPYTHON_CONCEPTS
      : HARDWARE_CONCEPTS;

  const data = list[lessonIndex] || list[0];

  return (
    <section
      className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
        isLight
          ? 'bg-white border-slate-200/90 shadow-xs'
          : 'bg-[#0f131d] border-slate-800/90'
      }`}
    >
      {/* Plain-Language Overview */}
      <div>
        <p className={`text-sm sm:text-[15px] leading-relaxed font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
          {data.summary}
        </p>
      </div>

      {/* Everyday Analogy Callout (Calm, editorial, works for kids & adults alike) */}
      <div
        className={`rounded-xl border p-4 flex items-start gap-3.5 ${
          isLight
            ? 'bg-amber-50/60 border-amber-200/80'
            : 'bg-amber-500/[0.06] border-amber-500/20'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
            isLight ? 'bg-amber-100 text-amber-700' : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
        </div>
        <div className="space-y-1 min-w-0">
          <div className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
            Gambaran Sederhana · {data.analogyTitle}
          </div>
          <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            {data.analogy}
          </p>
        </div>
      </div>

      {/* Key Takeaways & Core Code Patterns side-by-side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Key Takeaways */}
        <div
          className={`rounded-xl border p-4 space-y-2.5 ${
            isLight ? 'bg-slate-50/70 border-slate-200/80' : 'bg-slate-900/50 border-slate-800/80'
          }`}
        >
          <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            <Layers className="w-3.5 h-3.5 opacity-75" />
            <span>Poin Penting</span>
          </div>
          <ul className="space-y-2">
            {data.keyPoints.map((pt) => (
              <li
                key={pt}
                className={`flex items-start gap-2 text-xs sm:text-[13px] leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-500" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Core Syntax Patterns */}
        <div
          className={`rounded-xl border p-4 space-y-2.5 ${
            isLight ? 'bg-slate-50/70 border-slate-200/80' : 'bg-slate-900/50 border-slate-800/80'
          }`}
        >
          <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            <Code2 className="w-3.5 h-3.5 opacity-75" />
            <span>Perintah Inti yang Dipakai</span>
          </div>
          <div className="space-y-2">
            {data.pattern.map((item) => (
              <div
                key={item.label}
                className={`rounded-lg border px-3 py-2 flex flex-col gap-1 ${
                  isLight ? 'bg-white border-slate-200' : 'bg-[#090d16] border-slate-800'
                }`}
              >
                <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {item.label}
                </span>
                <code
                  className={`text-xs font-mono font-semibold break-all ${
                    isLight ? 'text-slate-900' : 'text-sky-300'
                  }`}
                >
                  {item.code}
                </code>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

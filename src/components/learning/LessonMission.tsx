import { useState, useEffect } from 'react';
import { Check, ClipboardCheck, Eye, Compass } from 'lucide-react';

const activities = {
  fundamental: [
    [
      'Ketik namamu sendiri di dalam perintah print("Halo, ..."), lalu jalankan program.',
      'Perhatikan bahwa teks di dalam tanda kutip langsung tampil di layar terminal.',
      'Tambahkan baris print() kedua di bawahnya untuk melihat urutan eksekusi dari atas ke bawah.',
    ],
    [
      'Ubah angka yang disimpan di dalam variabel, lalu jalankan ulang program.',
      'Nama variabel tetap sama, tetapi hasil keluarannya otomatis mengikuti nilai yang baru.',
      'Bandingkan angka 5 (tanpa tanda kutip) dengan teks "5" (memakai tanda kutip).',
    ],
    [
      'Ganti kata di dalam variabel teks dengan nama proyek atau robot buatanmu.',
      'Amati bagaimana tanda tambah (+) menyambungkan dua teks menjadi satu kalimat.',
      'Tambahkan spasi " " di tengah agar dua kata tidak saling menempel.',
    ],
    [
      'Uji program dengan angka di bawah batas dan di atas batas pada syarat if.',
      'Program hanya menjalankan cabang kode yang syaratnya bernilai benar (True).',
      'Coba masukkan angka yang sama persis dengan nilai batasnya dan amati hasilnya.',
    ],
    [
      'Tebak dulu berapa baris yang akan muncul, lalu jalankan perulangan for.',
      'Perintah yang menjorok ke dalam akan diulang sesuai jumlah angka di dalam range().',
      'Ubah range(5) menjadi range(3) atau range(8) lalu lihat perubahannya.',
    ],
    [
      'Panggil fungsi yang sama dua kali dengan nilai masukan (input) berbeda.',
      'Satu fungsi bisa digunakan berulang kali tanpa harus menulis ulang isi kodenya.',
      'Buat panggilan ketiga dengan kata atau angka pilihanmu sendiri.',
    ],
    [
      'Buat dua objek robot dari class yang sama dengan nama yang berbeda.',
      'Meskipun berasal dari cetakan sama, tiap objek menyimpan datanya sendiri-sendiri.',
      'Ubah nilai energi robot pertama, lalu periksa apakah energi robot kedua ikut berubah.',
    ],
    [
      'Amati bagaimana class anak mewarisi kemampuan yang sudah ada di class induk.',
      'Class anak memiliki semua metode induk sekaligus metode baru buatannya sendiri.',
      'Ubah isi salah satu metode pada class anak lalu jalankan ulang untuk melihat bedanya.',
    ],
  ],
  hardware: [
    [
      'Temukan posisi pin D13, pin GND, dan lampu kecil bertanda L pada papan Arduino Uno.',
      'Lampu L akan menyala saat pin D13 diberi HIGH (5V) dan padam saat diberi LOW (0V).',
      'Ubah delay(1000) menjadi delay(300) agar kedipan lampu menjadi lebih cepat.',
    ],
    [
      'Ikuti jalur kabel dari pin D8 dan D9 melewati resistor 220Ω menuju kaki positif (+) LED.',
      'Saat D8 bernilai HIGH dan D9 bernilai LOW, kedua LED menyala secara bergantian.',
      'Tukar nilai HIGH dan LOW pada kedua pin, lalu amati perubahan urutan nyalanya.',
    ],
    [
      'Sambungkan tombol di antara pin D2 dan GND, lalu uji saat tombol ditekan dan dilepas.',
      'Karena menggunakan INPUT_PULLUP, tombol yang ditekan justru terbaca LOW (0).',
      'Ubah logika if supaya LED hanya menyala selama tombol sedang ditahan.',
    ],
    [
      'Putar knop potensiometer perlahan dari kiri ke kanan sambil memantau nilai pin A0.',
      'Nilai analogRead(A0) bergerak mulus dari 0 (0 Volt) hingga 1023 (5 Volt).',
      'Coba perkirakan nilai ADC ketika knop diputar tepat seperempat putaran.',
    ],
    [
      'Uji beberapa angka pada analogWrite(9, ...): coba 0, 60, 128, dan 255.',
      'Semakin besar angka PWM (maksimal 255), semakin terang nyala lampu LED.',
      'Cari angka yang pas untuk membuat efek cahaya redup lembut seperti lampu tidur.',
    ],
    [
      'Pastikan angka pada Serial.begin(9600) cocok dengan kecepatan di Serial Monitor.',
      'Setiap kali Serial.println() dijalankan, satu baris data baru dikirim ke komputer.',
      'Tambahkan label teks sebelum angka agar hasil pembacaan sensor lebih jelas dibaca.',
    ],
    [
      'Periksa 4 sambungan layar LCD I2C: 5V ke VCC, GND ke GND, A4 ke SDA, dan A5 ke SCL.',
      'Hanya dengan 2 jalur sinyal (SDA & SCL), Arduino sudah bisa menulis teks ke layar.',
      'Jika layar menyala tetapi teks belum muncul, cek alamat 0x27 dan putar trimpot kontras.',
    ],
    [
      'Perhatikan pin D2 yang dipasangi attachInterrupt() untuk mendeteksi tekanan tombol.',
      'Berbeda dengan pembacaan biasa, interupsi merespons seketika meski program sedang delay().',
      'Klik tombol pemicu interupsi berkali-kali pada simulator di atas dan amati penghitungnya.',
    ],
  ],
  micropython: [
    [
      'Ubah angka jeda di dalam time.sleep(1) menjadi 0.2 detik lalu muat ke editor.',
      'Angka di dalam sleep() menentukan berapa detik LED bertahan menyala atau padam.',
      'Coba susun pola kedip sinyal SOS: tiga kedip cepat diikuti jeda lebih panjang.',
    ],
    [
      'Bandingkan terang LED saat pwm.duty() diisi angka kecil (150) dan angka besar (950).',
      'Lebar pulsa PWM menentukan besar daya rata-rata yang diterima oleh LED.',
      'Temukan nilai duty yang menghasilkan kecerahan sekitar setengah terang.',
    ],
    [
      'Geser pengatur potensiometer pada simulator lalu perhatikan angka pembacaan ADC.',
      'Tegangan pada GPIO34 diubah menjadi angka digital 12-bit antara 0 hingga 4095.',
      'Catat nilai terkecil saat knop diputar penuh ke kiri dan nilai terbesar saat ke kanan.',
    ],
    [
      'Cek sambungan pin I2C: GPIO21 ke SDA dan GPIO22 ke SCL pada modul OLED SSD1306.',
      'Teks yang ditulis dengan oled.text() baru tampil setelah oled.show() dipanggil.',
      'Ubah teks pada baris pertama menjadi nama atau judul proyek buatanmu.',
    ],
    [
      'Amati peran pin TRIG (memancarkan suara) dan pin ECHO (menangkap pantulan).',
      'Waktu tempuh pantulan suara diubah menjadi jarak dalam satuan sentimeter.',
      'Geser penghalang pada simulator menjauh dan perhatikan perubahan waktu pantulnya.',
    ],
    [
      'Perhatikan dua fungsi async def yang masing-masing memiliki await uasyncio.sleep().',
      'Saat satu tugas menunggu jeda, tugas lain langsung berjalan tanpa saling menghambat.',
      'Ubah durasi jeda salah satu tugas untuk membuat irama kedip dua LED yang berbeda.',
    ],
    [
      'Ikuti alur kode mulai dari koneksi ke Wi-Fi 2.4 GHz hingga membuka port web 80.',
      'Saat tombol di halaman web ditekan, ESP32 menerima perintah dan mengubah status GPIO2.',
      'Ubah judul halaman HTML di dalam kode menjadi nama panel kendalimu sendiri.',
    ],
    [
      'Bandingkan posisi target (Setpoint 90°) dengan grafik posisi aktual dari sensor.',
      'Selisih antara target dan posisi sekarang disebut Error yang terus dikoreksi oleh PID.',
      'Pikirkan ke arah mana motor harus berputar apabila nilai Error berubah menjadi negatif.',
    ],
    [
      'Amati bagian kode yang menjaga koneksi WebSocket tetap terbuka untuk kirim-terima data.',
      'Data terkirim seketika dalam dua arah tanpa harus memuat ulang koneksi.',
      'Ubah isi pesan JSON status yang dikirimkan oleh ESP32 setiap detik.',
    ],
    [
      'Telusuri alur data mulai dari kalimat perintah suara hingga diterjemahkan menjadi aksi LED.',
      'ESP32 hanya mengeksekusi perintah yang jelas setelah menerima respons dari server AI.',
      'Rancang perilaku cadangan apa yang sebaiknya terjadi jika koneksi Wi-Fi terputus.',
    ],
    [
      'Periksa 3 kabel utama mikrofon digital I2S: SCK (GPIO14), WS (GPIO15), dan SD (GPIO32).',
      'Suara sekitar langsung diubah menjadi deretan data audio digital oleh chip INMP441.',
      'Pastikan catu daya mikrofon masuk ke pin 3V3 (bukan 5V) sebelum menyalakan papan.',
    ],
  ],
};

export function LessonMission({
  category,
  index,
  themeMode = 'dark',
}: {
  category: keyof typeof activities;
  index: number;
  themeMode?: 'light' | 'dark';
}) {
  const steps = activities[category]?.[index];
  const [checked, setChecked] = useState<boolean[]>([false, false, false]);

  useEffect(() => {
    setChecked([false, false, false]);
  }, [category, index]);

  if (!steps) return null;
  const isLight = themeMode === 'light';
  const completedCount = checked.filter(Boolean).length;

  const meta = [
    { label: 'Langkah 1 · Coba', Icon: ClipboardCheck },
    { label: 'Langkah 2 · Amati', Icon: Eye },
    { label: 'Langkah 3 · Eksplorasi', Icon: Compass },
  ];

  const toggle = (i: number) => {
    setChecked((prev) => prev.map((v, idx) => (idx === i ? !v : v)));
  };

  return (
    <section
      className={`rounded-2xl border p-5 transition-colors ${
        isLight
          ? 'bg-white border-slate-200/90 shadow-xs'
          : 'bg-[#0f131d] border-slate-800/90'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <div>
          <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            Panduan Praktik
          </h3>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Ikuti tiga langkah berikut lalu centang setiap tahap yang sudah kamu coba.
          </p>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
            completedCount === steps.length
              ? isLight
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : isLight
              ? 'bg-slate-50 text-slate-600 border-slate-200'
              : 'bg-slate-900 text-slate-400 border-slate-800'
          }`}
        >
          {completedCount}/{steps.length} Selesai
        </span>
      </div>

      <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {steps.map((step, i) => {
          const isDone = checked[i];
          const Icon = meta[i]?.Icon || ClipboardCheck;
          return (
            <li key={step}>
              <button
                type="button"
                onClick={() => toggle(i)}
                className={`w-full h-full text-left rounded-xl p-3.5 border transition cursor-pointer flex flex-col gap-2 ${
                  isDone
                    ? isLight
                      ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                      : 'bg-emerald-500/[0.08] border-emerald-500/30 text-slate-200'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300 text-slate-700'
                    : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${isDone ? 'text-emerald-600 dark:text-emerald-400' : isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                    <Icon className="w-3.5 h-3.5 opacity-80" />
                    <span>{meta[i]?.label}</span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                      isDone
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : isLight
                        ? 'bg-white border-slate-300'
                        : 'bg-slate-950 border-slate-700'
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </div>
                <p className={`text-xs sm:text-[13px] leading-relaxed ${isDone ? 'line-through opacity-70' : isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {step}
                </p>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

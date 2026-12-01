import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface InteractiveTutorialProps {
  onComplete: () => void;
  onClose: () => void;
}

const STEPS = [
  {
    title: '1. Selamat Datang di Negeri Serba Naik!',
    subtitle: 'Bukan sekadar siapa paling kaya',
    body: 'Di MONOPOLI RAKYAT, Anda memulai dengan modal sama bersama 3 pemain lain. Pemenang ditentukan oleh kombinasi Uang Tunai, Nilai Aset, Tingkat Kesejahteraan (0–100%), Reputasi, Efisiensi Biaya Hidup, serta pengurangan Utang.',
    tip: 'Hati-hati: Jika kesejahteraan turun ke 0% atau aset habis disita bank, Anda langsung dinyatakan bangkrut!',
  },
  {
    title: '2. Giliran, Dadu 3D & Kamera Sinematik',
    subtitle: 'Kelilingi 36 petak kota Indonesia',
    body: 'Tekan tombol Lempar Dadu di dock bawah. Kamera 3D akan otomatis zoom ke dadu, mengikuti bidak karakter Anda melompat, lalu menyorot petak tujuan. Anda juga bisa menggeser papan dengan jari/mouse atau mengetuk petak apa pun untuk melihat detailnya.',
    tip: 'Gunakan tombol Sinematik / Penuh di dock bawah untuk berpindah sudut pandang kapan saja.',
  },
  {
    title: '3. Inflasi Dinamis & Gejolak 10 Giliran',
    subtitle: 'Ekonomi penuh kejutan',
    body: 'Setiap pergantian putaran, inflasi, harga BBM, harga pangan, dan tarif pajak terus berubah. Setiap 10 giliran sekali, Gejolak Ekonomi Nasional akan muncul secara acak—buka tab Grafik untuk memantau kurva kenaikannya!',
    tip: 'Setiap melintasi petak Mulai (Lapangan Kerja), Anda menerima gaji profesi sekaligus dipotong biaya hidup & transport.',
  },
  {
    title: '4. Sistem Korupsi Satire: Jalur Khusus',
    subtitle: 'Jalur Resmi vs Jalur Cepat',
    body: 'Pada petak pajak, proyek, perizinan, dan loket bantuan, Anda bisa memilih Jalur Resmi (aman & menaikkan reputasi) atau Jalur Cepat (diskon besar / dana instan, tapi menaikkan Risiko OTT).',
    tip: 'Jika tertangkap Operasi Tangkap Tangan (OTT), Anda didenda besar, reputasi anjlok, aset disita, dan ditahan 2 giliran di petak PEMERIKSAAN!',
  },
  {
    title: '5. Sistem Rakyat (Subsidi & BANSOS)',
    subtitle: 'Jaring pengaman saat dompet menipis',
    body: 'Pemain dengan kondisi ekonomi paling berat otomatis mendapat status Prioritas Subsidi dan berpeluang menerima bantuan pangan, diskon transport, dan bantuan kesehatan. Namun ingat—bantuan bisa tertunda oleh Kartu Event!',
    tip: 'Cek tab Bank & Aset untuk melihat siapa yang sedang memegang status Penerima Sistem Rakyat.',
  },
  {
    title: '6. Utang Bank & Penyitaan Aset',
    subtitle: 'Modal darurat dengan risiko bunga inflasi',
    body: 'Butuh dana cepat untuk beli properti atau bayar sewa? Buka tab Bank untuk meminjam uang. Namun waspadai bunga yang ikut naik bersama inflasi—menunggak cicilan 3 kali akan memicu penyitaan aset otomatis!',
    tip: 'Anda dapat meng-upgrade properti hingga Level 3 agar bangunan 3D menjulang tinggi dan tarif sewanya berlipat.',
  },
  {
    title: '7. Auto-Save Offline, Cloud Sync & Peringkat',
    subtitle: 'Main nyaman di HP maupun Desktop',
    body: 'Progres Anda disimpan otomatis setiap giliran sehingga aman saat aplikasi ditutup. Masuk dengan Google kapan saja untuk menyinkronkan permainan antar perangkat dan mengirim skor akhir ke Papan Peringkat Global!',
    tip: 'Mode Gelap Otomatis akan menyesuaikan pencahayaan kota 3D secara alami di malam hari (18:00–06:00).',
  },
];

export const InteractiveTutorial: React.FC<InteractiveTutorialProps> = ({
  onComplete,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold">
              Tutorial Pemula · Langkah {step + 1} dari {STEPS.length}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Tutup tutorial"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 w-full">
          <div
            className="h-full bg-[#D93829] transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <div className="text-xs font-semibold text-[#D93829] dark:text-red-400">
              {current.subtitle}
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {current.title}
            </h3>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {current.body}
          </p>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">Tips Strategi:</strong> {current.tip}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-35 flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Kembali
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Lewati
              </button>
              {isLast ? (
                <button
                  onClick={onComplete}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D93829] hover:bg-[#b92d20] text-white text-xs sm:text-sm font-bold"
                >
                  Selesai & Mulai Main
                </button>
              ) : (
                <button
                  onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-bold flex items-center gap-1"
                >
                  Lanjut <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

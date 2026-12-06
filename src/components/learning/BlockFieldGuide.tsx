import { useState } from 'react';
import { BookOpen, Search, ChevronDown } from 'lucide-react';
import blocks from '../../data/lessonBlocks.json';

const images = import.meta.glob('../../assets/lessons/blocks/*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

export function BlockFieldGuide({ themeMode = 'dark' }: { themeMode?: 'light' | 'dark' }) {
  const isLight = themeMode === 'light';
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(blocks[0].type);
  const matches = blocks.filter((b) =>
    [b.label, b.category, ...b.steps].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  const block = matches.find((b) => b.type === selected) ?? matches[0];
  const stepTitles = [
    'Fungsi Blok',
    'Contoh Pemakaian',
    'Cara Memasang',
    'Efek pada Perangkat',
    'Latihan Singkat',
    'Catatan Praktis',
  ];

  return (
    <details
      className={`rounded-2xl border transition-colors group ${
        isLight
          ? 'bg-white border-slate-200/90 text-slate-800 shadow-xs'
          : 'bg-[#0f131d] border-slate-800/90 text-slate-100'
      }`}
    >
      <summary className="px-5 py-3.5 font-bold text-xs sm:text-sm cursor-pointer flex items-center justify-between gap-2 select-none list-none">
        <span className="flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-sky-500 shrink-0" />
          <span>Kamus Blok Visual Arduino &amp; Sensor</span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-600'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            {blocks.length} Blok
          </span>
          <ChevronDown className="w-4 h-4 opacity-60 transition-transform group-open:rotate-180" />
        </span>
      </summary>

      <div className={`px-5 pb-5 pt-3 border-t space-y-4 ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-semibold">
            <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Cari fungsi atau komponen</span>
            <div className="relative mt-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                className={`w-full rounded-xl border pl-8 pr-3 py-2 text-xs font-medium outline-none transition ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-800 focus:bg-white focus:border-slate-400'
                    : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-slate-600'
                }`}
                placeholder="Misalnya: lampu, suhu, tombol, delay..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </label>

          {block && (
            <label className="block text-xs font-semibold">
              <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Pilih blok</span>
              <select
                aria-label="Pilih blok"
                className={`w-full rounded-xl border px-3 py-2 mt-1 text-xs font-semibold outline-none cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-800'
                    : 'bg-slate-950 border-slate-800 text-slate-100'
                }`}
                value={block.type}
                onChange={(e) => setSelected(e.target.value)}
              >
                {matches.map((b) => (
                  <option key={b.type} value={b.type}>
                    {b.category} · {b.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {block ? (
          <div className="space-y-3">
            <div
              className={`rounded-xl p-4 border flex flex-col sm:flex-row items-center gap-4 ${
                isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <div className="bg-white rounded-lg p-2 border border-slate-200/80 shrink-0">
                <img
                  className="max-h-20 max-w-full object-contain"
                  src={images['../../assets/lessons/blocks/' + block.type + '.png']}
                  alt={block.label}
                />
              </div>
              <div className="space-y-1 text-center sm:text-left">
                <span
                  className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                    isLight ? 'bg-sky-50 text-sky-700' : 'bg-sky-500/15 text-sky-300'
                  }`}
                >
                  {block.category}
                </span>
                <h4 className="text-sm font-bold">{block.label}</h4>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {block.steps[0]}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {block.steps.map((v, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/40 border-slate-800'
                  }`}
                >
                  <dt className={`font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    {stepTitles[i] || 'Informasi'}
                  </dt>
                  <dd className={`leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p role="status" className="text-xs py-2 opacity-75">
            Belum ada blok yang cocok dengan pencarianmu. Coba kata kunci seperti &ldquo;LED&rdquo; atau &ldquo;delay&rdquo;.
          </p>
        )}
      </div>
    </details>
  );
}

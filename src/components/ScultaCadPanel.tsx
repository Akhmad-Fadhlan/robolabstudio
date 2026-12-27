import React, { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Upload,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  SCULTA_PRESETS,
  getPresetDefaults,
  type ScultaPreset,
} from '../data/scultaPresets';
import {
  evaluateScultaPipe,
  exportScultaFormat,
  preloadScultaEngine,
  type ScultaEvalResult,
} from '../services/scultaEngineService';
import {
  generateAdaptiveCadFromPrompt,
  searchOpen3DCatalog,
  type OpenCatalogItem,
} from '../services/scultaAiService';

export interface ScultaCadPanelProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  sceneComponents: string[];
  onInsertStl: (name: string, stlBytes: Uint8Array, sourcePipe: string) => void;
  onImportFile: (file: File) => void;
}

const QUICK_PROMPTS = [
  'Casing ESP32 lubang USB depan & ventilasi atas',
  'Bracket sensor ultrasonik HC-SR04 dengan baut M3',
  'Masukkan motor DC TT kuning',
  'Sasis robot 2WD panjang 15 cm dengan slot roda',
  'Roda gigi 18 gigi modul 2 lubang poros 5mm',
];

type TabId = 'ai' | 'preset' | 'pipe' | 'search';

export const ScultaCadPanel: React.FC<ScultaCadPanelProps> = ({
  isOpen,
  onClose,
  isLight,
  sceneComponents,
  onInsertStl,
  onImportFile,
}) => {
  const [tab, setTab] = useState<TabId>('ai');
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(SCULTA_PRESETS[0].id);
  const [paramValues, setParamValues] = useState<Record<string, Record<string, number>>>(() => {
    const map: Record<string, Record<string, number>> = {};
    for (const p of SCULTA_PRESETS) map[p.id] = getPresetDefaults(p);
    return map;
  });
  const [pipeCode, setPipeCode] = useState<string>(() =>
    SCULTA_PRESETS[0].buildPipe(getPresetDefaults(SCULTA_PRESETS[0]))
  );
  const [modelName, setModelName] = useState<string>(SCULTA_PRESETS[0].name);
  const [evalRes, setEvalRes] = useState<ScultaEvalResult | null>(null);
  const [statusNote, setStatusNote] = useState<string>('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<OpenCatalogItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const selectedPreset: ScultaPreset =
    SCULTA_PRESETS.find((p) => p.id === selectedPresetId) || SCULTA_PRESETS[0];

  useEffect(() => {
    if (isOpen) {
      void preloadScultaEngine();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const runEval = async (code: string, nameHint?: string, autoInsert = false) => {
    setIsEvaluating(true);
    const res = await evaluateScultaPipe(code, { strict: false, unit: 'mm' });
    setEvalRes(res);
    setIsEvaluating(false);
    if (res.ok && res.stlBytes && autoInsert) {
      onInsertStl(nameHint || res.primaryPartName || 'Sculta CAD', res.stlBytes, code);
      setStatusNote(`"${nameHint || res.primaryPartName}" dimasukkan ke kanvas 3D (${res.tris} tris).`);
    }
    return res;
  };

  const handleRunPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text) return;
    setIsGenerating(true);
    setStatusNote('Memproses prompt lewat Adaptive Router…');
    try {
      const result = await generateAdaptiveCadFromPrompt(text, sceneComponents, pipeCode);
      setPipeCode(result.code);
      setModelName(result.name);
      setEvalRes(result.evalResult);
      setStatusNote(result.note);
      if (result.ok && result.evalResult.stlBytes) {
        onInsertStl(result.name, result.evalResult.stlBytes, result.code);
      } else {
        setTab('pipe');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyPreset = async (preset: ScultaPreset, values: Record<string, number>, insertNow: boolean) => {
    const code = preset.buildPipe(values);
    setPipeCode(code);
    setModelName(preset.name);
    setStatusNote('');
    await runEval(code, preset.name, insertNow);
  };

  const handleExport = async (fmt: 'stl' | '3mf' | 'step' | 'glb') => {
    setIsExporting(fmt);
    try {
      const out = await exportScultaFormat(pipeCode, fmt);
      if (!out.ok) {
        setStatusNote(`Export ${fmt.toUpperCase()} gagal: ${out.error}`);
        return;
      }
      const copy = new Uint8Array(out.bytes.byteLength);
      copy.set(out.bytes);
      const blob = new Blob([copy], { type: out.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(modelName || 'robolab-cad').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.${fmt}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusNote(`Export ${fmt.toUpperCase()} berhasil diunduh.`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleCatalogSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = catalogQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setStatusNote('');
    try {
      const items = await searchOpen3DCatalog(q);
      setCatalogResults(items);
      if (items.length === 0) {
        setStatusNote('Tidak ada hasil publik cocok. Anda tetap bisa generate via AI Studio atau impor file STL/3MF/GLB.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const localMatches = catalogQuery.trim()
    ? SCULTA_PRESETS.filter((p) => {
        const q = catalogQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.includes(q))
        );
      })
    : SCULTA_PRESETS.slice(0, 4);

  const surfaceCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#121722] border-slate-700/90 text-slate-100';
  const subtleCls = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-700'
    : 'bg-slate-900/70 border-slate-800 text-slate-300';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <aside
      role="dialog"
      aria-label="AI CAD Studio (Sculta)"
      className={`fixed right-3 top-16 bottom-3 w-[min(390px,calc(100vw-24px))] rounded-2xl border shadow-2xl z-[60] flex flex-col overflow-hidden ${surfaceCls}`}
    >
      {/* Header */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: 'var(--accent-primary, #2563eb)' }}
          >
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold leading-tight truncate">AI CAD Studio</div>
            <div className={`text-[10.5px] ${mutedCls}`}>Sculta WASM · Watertight · 0 API Berbayar</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup AI CAD Studio"
          className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className={`px-3 pt-2.5 pb-2 border-b grid grid-cols-4 gap-1 shrink-0 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-900/40'}`}>
        {(
          [
            { id: 'ai', label: 'AI', icon: Sparkles },
            { id: 'preset', label: 'Preset', icon: Layers },
            { id: 'pipe', label: 'Pipe', icon: Code2 },
            { id: 'search', label: 'Cari 3D', icon: Search },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition ${
              tab === id
                ? 'text-white shadow-sm'
                : isLight
                ? 'text-slate-600 hover:bg-white'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
            style={tab === id ? { background: 'var(--accent-primary, #2563eb)' } : undefined}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ── TAB 1: AI PROMPT ─────────────────────────────────────────── */}
        {tab === 'ai' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold">Deskripsikan model 3D yang dibutuhkan</label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Contoh: Buatkan casing ESP32 dengan lubang USB depan & ventilasi atas, atau masukkan motor TT kuning…"
                className={`w-full rounded-xl border px-3 py-2 text-[12px] outline-none resize-none ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-blue-500'
                    : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-blue-500'
                }`}
              />
            </div>

            <button
              type="button"
              disabled={isGenerating || !prompt.trim()}
              onClick={() => void handleRunPrompt()}
              className="w-full h-9 rounded-xl text-[12.5px] font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent-primary, #2563eb)' }}
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isGenerating ? 'Membuat Model 3D…' : 'Buat & Masukkan ke Kanvas'}</span>
            </button>

            <div className="space-y-1.5">
              <div className={`text-[10.5px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                Contoh Cepat
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setPrompt(qp);
                      void handleRunPrompt(qp);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] text-left cursor-pointer transition ${subtleCls} hover:opacity-85`}
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>

            <div className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${subtleCls}`}>
              Otomatis memilih <strong>Library Part Robotik</strong> jika cocok (mis. motor TT kuning), atau membuat part parametrik via <strong>Sculta WASM</strong> dengan <em>auto-repair</em> 1× jika diperlukan.
            </div>
          </div>
        )}

        {/* ── TAB 2: PRESET & PARAMETRIC SLIDERS ───────────────────────── */}
        {tab === 'preset' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {SCULTA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPresetId(p.id);
                    const vals = paramValues[p.id] || getPresetDefaults(p);
                    void handleApplyPreset(p, vals, false);
                  }}
                  className={`p-2 rounded-xl border text-left cursor-pointer transition ${
                    selectedPresetId === p.id
                      ? 'border-blue-500 ring-1 ring-blue-500/30'
                      : isLight
                      ? 'border-slate-200 hover:bg-slate-50'
                      : 'border-slate-800 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="text-[11.5px] font-bold truncate">{p.name}</div>
                  <div className={`text-[10px] ${mutedCls}`}>{p.category}</div>
                </button>
              ))}
            </div>

            <div className={`rounded-xl border p-3 space-y-2.5 ${subtleCls}`}>
              <div>
                <div className="text-[12.5px] font-bold">{selectedPreset.name}</div>
                <p className={`text-[11px] mt-0.5 ${mutedCls}`}>{selectedPreset.description}</p>
              </div>
              {selectedPreset.params.map((param) => {
                const cur = paramValues[selectedPreset.id]?.[param.id] ?? param.defaultValue;
                return (
                  <label key={param.id} className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{param.label}</span>
                      <span className="font-mono font-bold">
                        {cur} {param.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={param.min}
                      max={param.max}
                      step={param.step}
                      value={cur}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const nextVals = {
                          ...(paramValues[selectedPreset.id] || getPresetDefaults(selectedPreset)),
                          [param.id]: v,
                        };
                        setParamValues((prev) => ({ ...prev, [selectedPreset.id]: nextVals }));
                        setPipeCode(selectedPreset.buildPipe(nextVals));
                        setModelName(selectedPreset.name);
                      }}
                      className="w-full accent-blue-500 cursor-pointer"
                    />
                  </label>
                );
              })}

              <button
                type="button"
                disabled={isEvaluating}
                onClick={() =>
                  void handleApplyPreset(
                    selectedPreset,
                    paramValues[selectedPreset.id] || getPresetDefaults(selectedPreset),
                    true
                  )
                }
                className="w-full h-9 rounded-xl text-[12px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-primary, #2563eb)' }}
              >
                {isEvaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Bangun &amp; Masukkan ke Kanvas 3D</span>
              </button>
            </div>
          </div>
        )}

        {/* ── TAB 3: SCULTA-PIPE EDITOR ────────────────────────────────── */}
        {tab === 'pipe' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                aria-label="Nama model 3D"
                className={`flex-1 rounded-lg border px-2.5 py-1 text-[12px] font-semibold outline-none ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-900 border-slate-700'
                }`}
              />
            </div>
            <textarea
              rows={11}
              spellCheck={false}
              value={pipeCode}
              onChange={(e) => setPipeCode(e.target.value)}
              className={`w-full rounded-xl border p-3 font-mono text-[11px] leading-relaxed outline-none resize-y ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-[#0b0e14] border-slate-700 text-emerald-300'
              }`}
            />
            <button
              type="button"
              disabled={isEvaluating}
              onClick={() => void runEval(pipeCode, modelName, true)}
              className="w-full h-9 rounded-xl text-[12px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent-primary, #2563eb)' }}
            >
              {isEvaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Evaluasi &amp; Masukkan ke Kanvas 3D</span>
            </button>
          </div>
        )}

        {/* ── TAB 4: ADAPTIVE SEARCH & BAMBU HANDY / MAKERWORLD IMPORT ── */}
        {tab === 'search' && (
          <div className="space-y-3">
            <form onSubmit={handleCatalogSearch} className="flex gap-1.5">
              <input
                type="text"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder="Cari motor, gear, servo, casing…"
                className={`flex-1 h-9 rounded-xl border px-3 text-[12px] outline-none ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-900 border-slate-700'
                }`}
              />
              <button
                type="submit"
                disabled={isSearching}
                className="h-9 px-3 rounded-xl text-[12px] font-bold text-white cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-primary, #2563eb)' }}
              >
                {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            </form>

            {/* Direct import for Bambu Handy / MakerWorld / Printables */}
            <label
              className={`w-full rounded-xl border border-dashed p-3 flex items-center gap-3 cursor-pointer transition ${
                isLight
                  ? 'border-blue-300 bg-blue-50/60 hover:bg-blue-50 text-blue-900'
                  : 'border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/15 text-blue-200'
              }`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <div className="text-[11px] leading-snug">
                <div className="font-bold">Impor File .STL / .3MF / .GLB</div>
                <div className="opacity-80">Dari Bambu Handy, MakerWorld, atau Printables langsung ke kanvas</div>
              </div>
              <input
                type="file"
                accept=".stl,.3mf,.glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportFile(file);
                  e.target.value = '';
                }}
              />
            </label>

            {/* Local Instant Parts */}
            <div className="space-y-1.5">
              <div className={`text-[10.5px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                Library Lokal Instan ({localMatches.length})
              </div>
              <div className="space-y-1.5">
                {localMatches.map((p) => (
                  <div key={p.id} className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${subtleCls}`}>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold truncate">{p.name}</div>
                      <div className={`text-[10px] truncate ${mutedCls}`}>{p.category} · Siap masuk kanvas</div>
                    </div>
                    <button
                      type="button"
                      disabled={isEvaluating}
                      onClick={() => void handleApplyPreset(p, paramValues[p.id] || getPresetDefaults(p), true)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer shrink-0"
                      style={{ background: 'var(--accent-primary, #2563eb)' }}
                    >
                      Pasang
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Public Open 3D Catalog (Sketchfab downloadable) */}
            {catalogResults.length > 0 && (
              <div className="space-y-1.5">
                <div className={`text-[10.5px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                  Katalog Publik (Unduh lalu Impor)
                </div>
                <div className="space-y-1.5">
                  {catalogResults.map((item) => (
                    <a
                      key={item.id}
                      href={item.viewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`rounded-xl border p-2 flex items-center gap-2.5 transition ${subtleCls} hover:opacity-90`}
                    >
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="w-12 h-9 rounded-md object-cover shrink-0 bg-slate-800"
                        />
                      ) : (
                        <div className="w-12 h-9 rounded-md bg-slate-800 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-bold truncate">{item.name}</div>
                        <div className={`text-[10px] truncate ${mutedCls}`}>{item.author} · Sketchfab</div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Evaluation Health Card */}
        {evalRes && (
          <div
            className={`rounded-xl border px-3 py-2 text-[11px] space-y-1 ${
              evalRes.ok
                ? isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : isLight
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="inline-flex items-center gap-1">
                {evalRes.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                {evalRes.ok
                  ? evalRes.watertight
                    ? 'Watertight ✓ · Siap Cetak'
                    : 'Model Valid (Periksa mesh)'
                  : 'Evaluasi Gagal'}
              </span>
              <span className="font-mono text-[10px]">{evalRes.elapsedMs} ms</span>
            </div>
            {evalRes.ok ? (
              <div className="font-mono text-[10px] opacity-85">
                {evalRes.sizeMm ? `${evalRes.sizeMm[0]}×${evalRes.sizeMm[1]}×${evalRes.sizeMm[2]} mm · ` : ''}
                {evalRes.tris} tris · NM={evalRes.nonManifoldEdges}
              </div>
            ) : (
              <div className="font-mono text-[10px] break-words">{evalRes.error}</div>
            )}
          </div>
        )}

        {statusNote && (
          <div className={`text-[11px] leading-snug ${mutedCls}`}>{statusNote}</div>
        )}
      </div>

      {/* Footer Export Bar */}
      <div className={`px-4 py-3 border-t shrink-0 space-y-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-900/40'}`}>
        <div className={`text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
          Export CAD Siap Cetak (Sculta)
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(['stl', '3mf', 'step', 'glb'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              disabled={isExporting !== null}
              onClick={() => void handleExport(fmt)}
              className={`h-8 rounded-lg border text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-50 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
              }`}
            >
              {isExporting === fmt ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Download className="w-3 h-3" />
              )}
              {fmt}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};

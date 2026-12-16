import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Blocks,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  Layers,
  Loader2,
  Package,
  PlayCircle,
  Plus,
  Search,
  Terminal,
  Trash2,
  Lightbulb,
  X,
} from 'lucide-react';
import { ArduinoLogo } from './icons/ArduinoLogo';
import { PythonLogo } from './icons/PythonLogo';
import { IOT_LIBRARY_CATALOG } from '../data/iotLibraryCatalog';
import {
  type LibraryAccent,
  getBoardCoreVisual,
  getLibraryVisual,
} from '../data/libraryVisuals';
import './LibraryWorkbench.css';

const ACCENT_GRADIENTS: Record<LibraryAccent, string> = {
  sky: 'linear-gradient(145deg, #38bdf8, #0284c7)',
  indigo: 'linear-gradient(145deg, #6366f1, #4f46e5)',
  teal: 'linear-gradient(145deg, #14b8a6, #0d9488)',
  emerald: 'linear-gradient(145deg, #10b981, #059669)',
  amber: 'linear-gradient(145deg, #f59e0b, #d97706)',
  violet: 'linear-gradient(145deg, #8b5cf6, #7c3aed)',
  rose: 'linear-gradient(145deg, #f43f5e, #e11d48)',
};

const PYTHON_CAT_COLORS: Record<string, string> = {
  IoT: 'linear-gradient(145deg, #10b981, #059669)',
  Web: 'linear-gradient(145deg, #38bdf8, #0284c7)',
  Data: 'linear-gradient(145deg, #6366f1, #4f46e5)',
  'AI & Visi': 'linear-gradient(145deg, #8b5cf6, #7c3aed)',
  Aplikasi: 'linear-gradient(145deg, #f59e0b, #d97706)',
};

export interface LibraryWorkbenchProps {
  themeMode: 'light' | 'dark';
  packages: { arduino: any[]; python: any[]; boards: any[] };
  pkgTab: 'arduino' | 'python' | 'boards';
  setPkgTab: (tab: 'arduino' | 'python' | 'boards') => void;
  pkgSearch: string;
  setPkgSearch: (q: string) => void;
  libCategoryFilter: 'Semua' | 'Sensor' | 'Display' | 'IoT' | 'Aktuator';
  setLibCategoryFilter: (cat: 'Semua' | 'Sensor' | 'Display' | 'IoT' | 'Aktuator') => void;
  libStatusFilter: 'all' | 'installed';
  setLibStatusFilter: (s: 'all' | 'installed') => void;
  showCustomGithubForm: boolean;
  setShowCustomGithubForm: React.Dispatch<React.SetStateAction<boolean>>;
  customGithubUrlInput: string;
  setCustomGithubUrlInput: (v: string) => void;
  installingLib: string | null;
  uninstallingMap: Record<string, boolean>;
  installingMap: Record<string, { loading: boolean; progress?: string }>;
  desktopPython: boolean;
  pipFeedback: string;
  projectsList: any[];
  findKnownLibrary: (name: string) => { mainHeader?: string; methods?: any[] } | undefined;
  handleToggleLibraryBlock: (lib: any, install: boolean) => void;
  openLibraryBlocks: (libName: string) => void;
  handleOpenTemplate: (templateName: string, destination?: 'ide' | 'simulator' | 'stay') => void;
  handleInstallPkg: (type: 'arduino' | 'python', name: string) => void;
  handleUninstallPkg: (type: 'arduino' | 'python', name: string) => void;
  handleInstallBoardCore: (displayName: string, coreName: string, url?: string) => void;
}

function mergeArduinoCatalog(installedArduino: any[]) {
  const catalogMap = new Map<string, any>();
  IOT_LIBRARY_CATALOG.forEach((item) => catalogMap.set(item.name.toLowerCase(), item));
  (installedArduino || []).forEach((p: any) => {
    const key = (p.name || '').toLowerCase();
    if (!key) return;
    if (!catalogMap.has(key)) {
      catalogMap.set(key, {
        name: p.name,
        displayName: p.displayName || p.name,
        author: p.author || 'Arduino / Community',
        desc: p.desc || `Pustaka C++ ${p.name}`,
        cat: p.cat || 'Core',
        version: p.version || '1.0.0',
        githubUrl: p.githubUrl || '',
        tags: p.tags || [key],
      });
    }
  });
  return Array.from(catalogMap.values());
}

/* ── Reusable Claymorphism Arduino Library Card ────────────────────────────── */
interface ArduinoLibCardProps {
  lib: any;
  isLight: boolean;
  installedPkg: any;
  isInstalling: boolean;
  isUninstalling: boolean;
  headerFile: string;
  methodCount: number;
  matchingExample: any;
  onInstall: () => void;
  onUninstall: () => void;
  onOpenBlocks: () => void;
  onOpenSimExample?: () => void;
}

const ArduinoLibraryCard: React.FC<ArduinoLibCardProps> = ({
  lib,
  isLight,
  installedPkg,
  isInstalling,
  isUninstalling,
  headerFile,
  methodCount,
  matchingExample,
  onInstall,
  onUninstall,
  onOpenBlocks,
  onOpenSimExample,
}) => {
  const isInstalled = Boolean(installedPkg);
  const visual = getLibraryVisual(lib.name, lib.cat);
  const catGradient = ACCENT_GRADIENTS[visual.accent];

  return (
    <div className={`clay-lib-card group ${isInstalled ? 'is-installed' : ''}`}>
      {/* Real Hardware Component Showcase */}
      <div
        className={`clay-lib-stage ${
          visual.imageFit === 'contain' ? 'is-light-backdrop' : ''
        }`}
      >
        <img
          src={visual.image}
          alt={visual.componentLabel}
          loading="lazy"
          decoding="async"
          className={`clay-lib-photo ${
            visual.imageFit === 'contain' ? 'object-contain p-3' : 'object-cover'
          }`}
        />
        <div className="clay-lib-stage-scrim" />

        {/* Top-left category pill */}
        <span
          className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-md"
          style={{ background: catGradient }}
        >
          {lib.cat === 'IoT' ? 'IoT & Cloud' : lib.cat || 'Core'}
        </span>

        {/* Top-right status or difficulty badge */}
        {isInstalled ? (
          <span
            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-md"
            style={{ background: 'linear-gradient(145deg, #10b981, #059669)' }}
          >
            <Check className="w-3 h-3" strokeWidth={3} />
            Terpasang
          </span>
        ) : (
          <span
            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold text-slate-900 shadow-md"
            style={{ background: 'rgba(255, 255, 255, 0.92)' }}
          >
            <Layers className="w-3 h-3" style={{ color: 'var(--accent-primary, #0284c7)' }} />
            {visual.level}
          </span>
        )}

        {/* Bottom real component label + interface pill */}
        <div className="clay-lib-stage-caption">
          <span className="clay-lib-caption-pill">
            <Cpu className="w-3 h-3 text-sky-300 shrink-0" />
            <span className="truncate">{visual.componentLabel}</span>
          </span>
          <span className="clay-lib-caption-pill shrink-0 !text-[9.5px] !px-2">
            {visual.interfaceTag}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="pt-3.5 px-1 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3
              className={`text-[15px] font-extrabold leading-snug tracking-tight ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {lib.displayName || lib.name}
            </h3>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span
                className={`text-[11px] font-semibold ${
                  isLight ? 'text-blue-600' : 'text-sky-300/90'
                }`}
              >
                {lib.author || 'Arduino Community'}
              </span>
              <span className={`text-[10px] font-mono ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                v{lib.version || '1.0.0'}
              </span>
              {lib.githubUrl && (
                <a
                  href={lib.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className={`inline-flex items-center gap-0.5 text-[10.5px] font-bold hover:underline ${
                    isLight ? 'text-sky-600' : 'text-sky-400'
                  }`}
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>
          </div>
        </div>

        <p
          className={`text-[12px] leading-relaxed mt-2 line-clamp-2 ${
            isLight ? 'text-slate-600' : 'text-slate-300/90'
          }`}
        >
          {lib.desc}
        </p>

        {/* Friendly beginner use-case callout */}
        <div className="clay-lib-usecase mt-2.5">
          <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary, #0284c7)' }} />
          <span>
            <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>Cocok untuk:</strong>{' '}
            {visual.useCase}
          </span>
        </div>

        {/* Technical Metadata Chips */}
        <div className="flex flex-wrap items-center gap-1.5 mt-3 mb-3.5">
          <code className="clay-lib-chip font-mono">
            <Code2 className="w-3 h-3 text-indigo-500 shrink-0" />
            <span>#include &lt;{headerFile}&gt;</span>
          </code>
          {methodCount > 0 && (
            <span className="clay-lib-chip">
              <Blocks className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>{methodCount} Blok Siap Pakai</span>
            </span>
          )}
        </div>

        {/* Action Footer */}
        <div
          className="mt-auto pt-3 flex flex-wrap items-center justify-between gap-2"
          style={{
            borderTop: isLight
              ? '1px solid rgba(148, 163, 184, 0.22)'
              : '1px solid rgba(255, 255, 255, 0.07)',
          }}
        >
          {matchingExample && onOpenSimExample ? (
            <button
              type="button"
              onClick={onOpenSimExample}
              title={`Uji contoh rangkaian ${matchingExample.name} di Simulator`}
              className="clay-lib-btn clay-lib-btn-soft !py-2 !px-3 !text-[11.5px]"
            >
              <PlayCircle className="w-3.5 h-3.5 text-emerald-500" />
              <span>Uji Simulasi</span>
            </button>
          ) : (
            <span
              className={`text-[10.5px] font-semibold ${
                isLight ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {isInstalled ? 'Siap dipakai di Blockly & C++' : 'Klik pasang untuk aktifkan'}
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {isInstalled ? (
              <>
                <button
                  type="button"
                  onClick={onOpenBlocks}
                  className="clay-lib-btn clay-lib-btn-emerald !py-2 !px-3.5 !text-[11.5px]"
                >
                  <Blocks className="w-3.5 h-3.5" />
                  <span>Buka Blok</span>
                </button>
                <button
                  type="button"
                  disabled={isUninstalling}
                  onClick={onUninstall}
                  className="clay-lib-btn clay-lib-btn-danger !py-2 !px-2.5 !text-[11.5px]"
                  title={`Nonaktifkan ${lib.name} dari toolbox Blockly`}
                  aria-label={`Copot ${lib.name}`}
                >
                  {isUninstalling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isInstalling}
                onClick={onInstall}
                className="clay-lib-btn clay-lib-btn-primary !py-2 !px-4 !text-[11.5px]"
              >
                {isInstalling ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Memasang...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" strokeWidth={2.8} />
                    <span>Pasang Library</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   MAIN LIBRARY WORKBENCH PAGE (TAB 3: currentTab === 'packages')
   ============================================================================ */
export const LibraryWorkbench: React.FC<LibraryWorkbenchProps> = ({
  themeMode,
  packages,
  pkgTab,
  setPkgTab,
  pkgSearch,
  setPkgSearch,
  libCategoryFilter,
  setLibCategoryFilter,
  libStatusFilter,
  setLibStatusFilter,
  showCustomGithubForm,
  setShowCustomGithubForm,
  customGithubUrlInput,
  setCustomGithubUrlInput,
  installingLib,
  uninstallingMap,
  installingMap,
  desktopPython,
  pipFeedback,
  projectsList,
  findKnownLibrary,
  handleToggleLibraryBlock,
  openLibraryBlocks,
  handleOpenTemplate,
  handleInstallPkg,
  handleUninstallPkg,
  handleInstallBoardCore,
}) => {
  const isLight = themeMode === 'light';
  const [pyCategoryFilter, setPyCategoryFilter] = useState<string>('Semua');

  const installedArduinoCount = (packages.arduino || []).filter((p: any) => p.installed).length;
  const installedPythonCount = (packages.python || []).filter((p: any) => p.installed).length;
  const installedBoardsCount = (packages.boards || []).filter((b: any) => b.installed).length;

  const allArduinoItems = useMemo(
    () => mergeArduinoCatalog(packages.arduino || []),
    [packages.arduino]
  );

  const arduinoCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Semua: allArduinoItems.length,
      Sensor: 0,
      Display: 0,
      IoT: 0,
      Aktuator: 0,
    };
    allArduinoItems.forEach((item) => {
      if (counts[item.cat] !== undefined) counts[item.cat] += 1;
    });
    return counts;
  }, [allArduinoItems]);

  const filteredArduino = useMemo(() => {
    const query = pkgSearch.toLowerCase().trim();
    return allArduinoItems.filter((item) => {
      const isInstalled = (packages.arduino || []).some(
        (p: any) => p.name.toLowerCase() === item.name.toLowerCase() && p.installed
      );
      if (libStatusFilter === 'installed' && !isInstalled) return false;
      if (libCategoryFilter !== 'Semua' && item.cat !== libCategoryFilter) return false;
      if (!query) return true;
      const visual = getLibraryVisual(item.name, item.cat);
      const hay = [
        item.name,
        item.displayName || '',
        item.desc || '',
        item.author || '',
        visual.componentLabel,
        visual.interfaceTag,
        visual.useCase,
        ...(Array.isArray(item.tags) ? item.tags : []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }, [allArduinoItems, packages.arduino, libStatusFilter, libCategoryFilter, pkgSearch]);

  const pythonCategories = useMemo(() => {
    const cats = new Set<string>(['Semua']);
    (packages.python || []).forEach((p: any) => {
      if (p.category) cats.add(p.category);
    });
    return Array.from(cats);
  }, [packages.python]);

  const filteredPython = useMemo(() => {
    const q = pkgSearch.toLowerCase().trim();
    return (packages.python || []).filter((p: any) => {
      if (pyCategoryFilter !== 'Semua' && p.category !== pyCategoryFilter) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.desc || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
      );
    });
  }, [packages.python, pyCategoryFilter, pkgSearch]);

  const filteredBoards = useMemo(() => {
    const q = pkgSearch.toLowerCase().trim();
    return (packages.boards || []).filter((p: any) => {
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.desc || '').toLowerCase().includes(q)
      );
    });
  }, [packages.boards, pkgSearch]);

  const handleAddCustomGithubRepo = () => {
    const raw = customGithubUrlInput.trim();
    if (!raw) return;
    const match = raw.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
    const repoName = match
      ? match[2].replace(/\.git$/i, '')
      : raw.split('/').pop()?.replace(/\.git$/i, '') || raw;
    const author = match ? match[1] : 'GitHub Repository';
    const githubUrl = raw.startsWith('http')
      ? raw
      : match
      ? `https://github.com/${match[1]}/${repoName}`
      : '';
    handleToggleLibraryBlock(
      {
        name: repoName,
        author,
        desc: `Pustaka Arduino kustom yang diimpor dari ${githubUrl || repoName}`,
        version: '1.0.0',
        githubUrl,
      },
      true
    );
    setCustomGithubUrlInput('');
    setShowCustomGithubForm(false);
  };

  return (
    <div
      className={`clay-lib-root absolute inset-0 overflow-y-auto px-4 sm:px-7 py-5 sm:py-6 ${
        isLight ? 'clay-lib-light' : 'clay-lib-dark'
      }`}
      style={{ background: 'transparent' }}
    >
      <div className="max-w-7xl mx-auto space-y-6 pb-10">
        {/* ── CLAY HERO HEADER ───────────────────────────────────────────── */}
        <div className="clay-lib-hero">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className="w-14 h-14 rounded-[20px] flex items-center justify-center text-white shrink-0"
                style={{
                  background: 'var(--accent-gradient, linear-gradient(145deg, #38bdf8, #0284c7))',
                  boxShadow:
                    '0 12px 24px -6px rgba(var(--accent-rgb, 14, 165, 233), 0.45), inset 3px 4px 8px rgba(255,255,255,0.42), inset -4px -5px 10px rgba(0,0,0,0.22)',
                }}
              >
                <Package className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2
                    className={`text-xl sm:text-2xl font-extrabold tracking-tight ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Pusat Library &amp; Komponen
                  </h2>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider border"
                    style={{
                      background: isLight ? 'var(--theme-pill-bg, #e0f2fe)' : 'rgba(var(--accent-rgb, 56, 189, 248), 0.18)',
                      color: isLight ? 'var(--theme-pill-text, #075985)' : 'var(--accent-primary, #38bdf8)',
                      borderColor: isLight ? 'var(--theme-pill-border, #bae6fd)' : 'rgba(var(--accent-rgb, 56, 189, 248), 0.32)',
                    }}
                  >
                    <Cpu className="w-3 h-3" />
                    Katalog Hardware
                  </span>
                </div>
                <p
                  className={`text-xs sm:text-[13.5px] mt-1 max-w-2xl leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  Pasang pustaka sensor, layar, aktuator, dan layanan IoT agar blok visual Blockly serta header C++ langsung siap dipakai.
                </p>

                {/* Beginner-friendly 3-step guide pills */}
                <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px] font-bold">
                  <span className="clay-lib-chip">
                    <span
                      className="w-4 h-4 rounded-full text-white inline-flex items-center justify-center text-[10px]"
                      style={{ background: 'var(--accent-gradient, #0284c7)' }}
                    >
                      1
                    </span>
                    Pilih Komponen
                  </span>
                  <span className="clay-lib-chip">
                    <span
                      className="w-4 h-4 rounded-full text-white inline-flex items-center justify-center text-[10px]"
                      style={{ background: 'var(--accent-gradient, #0284c7)' }}
                    >
                      2
                    </span>
                    Klik Pasang Library
                  </span>
                  <span className="clay-lib-chip">
                    <span className="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center text-[10px]">
                      3
                    </span>
                    Langsung Pakai di Blockly / Simulasi
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Summary Clay Tiles */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="clay-lib-stat">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                  style={{ background: 'linear-gradient(145deg, #10b981, #059669)' }}
                >
                  <Check className="w-5 h-5" strokeWidth={2.8} />
                </div>
                <div>
                  <div
                    className={`text-lg font-extrabold leading-none ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {installedArduinoCount}
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-1 ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Aktif di Toolbox
                  </div>
                </div>
              </div>

              <div className="clay-lib-stat">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                  style={{ background: 'linear-gradient(145deg, #6366f1, #4f46e5)' }}
                >
                  <Layers className="w-5 h-5" strokeWidth={2.3} />
                </div>
                <div>
                  <div
                    className={`text-lg font-extrabold leading-none ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {allArduinoItems.length}
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-1 ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Modul Hardware
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── CONTROLS BAR: TABS + SEARCH + IMPORT ───────────────────────── */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="clay-lib-tray">
            {(
              [
                {
                  id: 'arduino',
                  label: 'Library Arduino & IoT',
                  count: installedArduinoCount,
                  icon: <ArduinoLogo className="w-4 h-4" />,
                },
                {
                  id: 'python',
                  label: 'Paket Python (PyPI)',
                  count: installedPythonCount,
                  icon: <PythonLogo className="w-4 h-4" />,
                },
                {
                  id: 'boards',
                  label: 'Board Cores (MCU)',
                  count: installedBoardsCount,
                  icon: <Cpu className="w-4 h-4" />,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPkgTab(tab.id)}
                className={`clay-lib-tab ${pkgTab === tab.id ? 'is-active' : ''}`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-full ${
                    pkgTab === tab.id
                      ? 'bg-white/25 text-white'
                      : isLight
                      ? 'bg-white/80 text-slate-600'
                      : 'bg-white/8 text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <p className="text-xs leading-relaxed max-w-xs">Library untuk board fisik dapat memerlukan perangkat asli. Periksa ketersediaan komponen di katalog simulator.</p>
              <div className="clay-lib-search flex-1 lg:w-80">
              <Search
                className={`w-4 h-4 ml-3.5 shrink-0 ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              />
              <input
                type="text"
                aria-label="Cari paket" placeholder="Cari sensor, OLED, servo, RFID, Blynk..."
                value={pkgSearch}
                onChange={(e) => setPkgSearch(e.target.value)}
                className={`w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-[13px] font-semibold outline-none ${
                  isLight
                    ? 'text-slate-800 placeholder-slate-400'
                    : 'text-slate-100 placeholder-slate-500'
                }`}
              />
              {pkgSearch && (
                <button
                  type="button"
                  onClick={() => setPkgSearch('')}
                  className={`mr-2.5 p-1 rounded-full cursor-pointer ${
                    isLight
                      ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                      : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {pkgTab === 'arduino' && (
              <button
                type="button"
                onClick={() => setShowCustomGithubForm((prev) => !prev)}
                className={`clay-lib-btn shrink-0 !py-2.5 !px-4 ${
                  showCustomGithubForm ? 'clay-lib-btn-primary' : 'clay-lib-btn-soft'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Impor GitHub</span>
              </button>
            )}
          </div>
        </div>

        {/* Optional Custom GitHub Importer Card */}
        <AnimatePresence>
          {pkgTab === 'arduino' && showCustomGithubForm && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="clay-lib-hero !py-4 !px-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div
                  className={`text-sm font-extrabold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  Impor Library Arduino dari URL GitHub
                </div>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Tempel link repo seperti{' '}
                  <code className="font-mono font-bold">
                    https://github.com/adafruit/DHT-sensor-library
                  </code>{' '}
                  untuk memasang blok &amp; header kustom.
                </p>
              </div>
              <div className="flex items-center gap-2.5 md:w-[420px]">
                <div className="clay-lib-search flex-1">
                  <input
                    type="text"
                    value={customGithubUrlInput}
                    onChange={(e) => setCustomGithubUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCustomGithubRepo();
                    }}
                    placeholder="https://github.com/owner/library-name"
                    className={`w-full bg-transparent px-3.5 py-2.5 text-xs font-mono font-semibold outline-none ${
                      isLight ? 'text-slate-800' : 'text-slate-100'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomGithubRepo}
                  className="clay-lib-btn clay-lib-btn-primary !py-2.5 !px-5 shrink-0"
                >
                  Pasang
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── TAB 1: ARDUINO LIBRARIES (REAL COMPONENT CARDS) ────────────── */}
        {pkgTab === 'arduino' && (
          <div className="space-y-5">
            {/* Category & Status Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {(['Semua', 'Sensor', 'Display', 'IoT', 'Aktuator'] as const).map((cat) => {
                  const active = libCategoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLibCategoryFilter(cat)}
                      className={`clay-lib-pill ${active ? 'is-active' : ''}`}
                    >
                      <span>{cat === 'IoT' ? 'IoT & Cloud' : cat}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          active
                            ? 'bg-white/25 text-white'
                            : isLight
                            ? 'bg-slate-200/80 text-slate-600'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {arduinoCategoryCounts[cat] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('all')}
                  className={`clay-lib-pill ${libStatusFilter === 'all' ? 'is-active' : ''}`}
                >
                  Semua Katalog
                </button>
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('installed')}
                  className={`clay-lib-pill ${
                    libStatusFilter === 'installed' ? 'is-emerald' : ''
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                  <span>Terpasang ({installedArduinoCount})</span>
                </button>
              </div>
            </div>

            {/* Cards Grid */}
            {filteredArduino.length === 0 ? (
              <div className="clay-lib-hero text-center py-14 space-y-2">
                <Package className="w-10 h-10 mx-auto opacity-35" />
                <p
                  className={`text-base font-extrabold ${
                    isLight ? 'text-slate-800' : 'text-slate-100'
                  }`}
                >
                  Tidak ada library yang cocok dengan filter ini
                </p>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Coba kata kunci lain (misalnya DHT11, OLED, Servo, RFID) atau klik tombol &ldquo;Impor GitHub&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredArduino.map((lib) => {
                  const installedPkg = (packages.arduino || []).find(
                    (p: any) =>
                      p.name.toLowerCase() === lib.name.toLowerCase() && p.installed
                  );
                  const known = findKnownLibrary(lib.name);
                  const headerFile = lib.name === 'DHT sensor library' ? 'DHT.h' : known?.mainHeader ||
                    installedPkg?.headers?.[0] ||
                    `${lib.name.replace(/\s+/g, '_')}.h`;
                  const methodCount = lib.name === 'DHT sensor library' ? 3 : lib.name === 'LiquidCrystal_I2C' ? 4 : known?.methods?.length || installedPkg?.parsedApi?.methods?.length || 0;
                  const matchingExample = projectsList.find(
                    (p) =>
                      ((p as any).libraryName || '').toLowerCase() ===
                      lib.name.toLowerCase()
                  );

                  return (
                    <ArduinoLibraryCard
                      key={lib.name}
                      lib={lib}
                      isLight={isLight}
                      installedPkg={installedPkg}
                      isInstalling={installingLib === lib.name}
                      isUninstalling={Boolean(uninstallingMap[lib.name])}
                      headerFile={headerFile}
                      methodCount={methodCount}
                      matchingExample={matchingExample}
                      onInstall={() => handleToggleLibraryBlock(lib, true)}
                      onUninstall={() => handleToggleLibraryBlock(lib, false)}
                      onOpenBlocks={() => openLibraryBlocks(lib.name)}
                      onOpenSimExample={
                        matchingExample
                          ? () => handleOpenTemplate(matchingExample.name, 'simulator')
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: PYTHON PIP PACKAGES (CLAY CARDS) ────────────────────── */}
        {pkgTab === 'python' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {pythonCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPyCategoryFilter(cat)}
                    className={`clay-lib-pill ${pyCategoryFilter === cat ? 'is-active' : ''}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {pipFeedback && (
                <span
                  role="status"
                  className="clay-lib-chip !text-emerald-600 dark:!text-emerald-300 font-mono"
                >
                  <Check className="w-3.5 h-3.5" />
                  {pipFeedback}
                </span>
              )}
            </div>

            <div className="clay-lib-usecase !rounded-2xl !px-4 !py-3 !text-xs">
              <Terminal className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
              <span>
                {desktopPython
                  ? 'Paket di bawah ini dapat dipasang langsung ke environment Python lokal yang terhubung dengan RoboLab Desktop.'
                  : 'Mode Web: Klik tombol "Salin pip" untuk menyalin perintah instalasi ke terminal Python lokal Anda.'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredPython.map((pkg: any) => {
                const catBg =
                  PYTHON_CAT_COLORS[pkg.category] ||
                  'linear-gradient(145deg, #38bdf8, #0284c7)';
                return (
                  <div
                    key={pkg.name}
                    className={`clay-lib-card ${pkg.installed ? 'is-installed' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
                          style={{ background: catBg }}
                        >
                          <PythonLogo className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3
                            className={`text-[15px] font-extrabold font-mono truncate ${
                              isLight ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {pkg.name}
                          </h3>
                          <span
                            className="inline-block mt-0.5 px-2 py-0.2 rounded-full text-[10px] font-extrabold text-white"
                            style={{ background: catBg }}
                          >
                            {pkg.category || 'Python'}
                            {pkg.version ? ` · v${pkg.version}` : ''}
                          </span>
                        </div>
                      </div>
                      {pkg.installed && (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold text-white shrink-0"
                          style={{ background: 'linear-gradient(145deg, #10b981, #059669)' }}
                        >
                          <Check className="w-3 h-3" strokeWidth={3} />
                          Terpasang
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-xs leading-relaxed mt-3 mb-4 flex-1 ${
                        isLight ? 'text-slate-600' : 'text-slate-300/90'
                      }`}
                    >
                      {pkg.desc}
                    </p>

                    <div
                      className="pt-3 flex items-center justify-between gap-2"
                      style={{
                        borderTop: isLight
                          ? '1px solid rgba(148, 163, 184, 0.22)'
                          : '1px solid rgba(255, 255, 255, 0.07)',
                      }}
                    >
                      <code className="clay-lib-chip font-mono truncate max-w-[175px]">
                        pip install {pkg.name}
                      </code>
                      {pkg.installed ? (
                        <button
                          type="button"
                          disabled={uninstallingMap[pkg.name]}
                          onClick={() => handleUninstallPkg('python', pkg.name)}
                          className="clay-lib-btn clay-lib-btn-danger !py-1.5 !px-3 !text-[11px]"
                        >
                          {uninstallingMap[pkg.name] ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Copot</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={installingMap[pkg.name]?.loading}
                          onClick={() => handleInstallPkg('python', pkg.name)}
                          className="clay-lib-btn clay-lib-btn-primary !py-1.5 !px-3.5 !text-[11px] shrink-0"
                        >
                          {installingMap[pkg.name]?.loading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{installingMap[pkg.name]?.progress || 'Mengunduh...'}</span>
                            </>
                          ) : desktopPython ? (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>Pasang</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin pip</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 3: BOARD CORES (REAL BOARD PHOTO CLAY CARDS) ───────────── */}
        {pkgTab === 'boards' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredBoards.map((pkg: any) => {
              const coreVis = getBoardCoreVisual(pkg.name);
              const isLoading = Boolean(installingMap[pkg.name]?.loading);
              return (
                <div
                  key={pkg.name}
                  className={`clay-lib-card group ${pkg.installed ? 'is-installed' : ''}`}
                >
                  <div className="clay-lib-stage is-light-backdrop">
                    <img
                      src={coreVis.image}
                      alt={pkg.name}
                      loading="lazy"
                      className="clay-lib-photo object-contain p-3"
                    />
                    <span
                      className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-md"
                      style={{ background: 'linear-gradient(145deg, #6366f1, #4f46e5)' }}
                    >
                      {coreVis.badge}
                    </span>
                    {pkg.installed && (
                      <span
                        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-md"
                        style={{ background: 'linear-gradient(145deg, #10b981, #059669)' }}
                      >
                        <Check className="w-3 h-3" strokeWidth={3} />
                        Core Aktif
                      </span>
                    )}
                  </div>

                  <div className="pt-3.5 px-1 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3
                          className={`text-[15px] font-extrabold tracking-tight ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {pkg.name}
                        </h3>
                        <p
                          className={`text-[11px] font-semibold mt-0.5 ${
                            isLight ? 'text-blue-600' : 'text-sky-300'
                          }`}
                        >
                          {coreVis.chip}
                        </p>
                      </div>
                      <span className="clay-lib-chip font-mono">v{pkg.version}</span>
                    </div>

                    <p
                      className={`text-xs leading-relaxed mt-2 mb-4 flex-1 ${
                        isLight ? 'text-slate-600' : 'text-slate-300/90'
                      }`}
                    >
                      {pkg.desc}
                    </p>

                    <div
                      className="pt-3 flex items-center justify-between gap-2"
                      style={{
                        borderTop: isLight
                          ? '1px solid rgba(148, 163, 184, 0.22)'
                          : '1px solid rgba(255, 255, 255, 0.07)',
                      }}
                    >
                      <span
                        className={`text-[10px] font-mono truncate max-w-[180px] ${
                          isLight ? 'text-slate-400' : 'text-slate-500'
                        }`}
                        title={pkg.url}
                      >
                        {pkg.url}
                      </span>
                      <button
                        type="button"
                        disabled={pkg.installed || isLoading}
                        onClick={() => {
                          const coreMap: Record<string, { coreName: string; url?: string }> = {
                            'ESP32 Arduino': {
                              coreName: 'esp32:esp32',
                              url: 'https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json',
                            },
                            'Arduino AVR Boards': {
                              coreName: 'arduino:avr',
                              url: 'https://downloads.arduino.cc/packages/package_index.json',
                            },
                            'ESP8266 Arduino': {
                              coreName: 'esp8266:esp8266',
                              url: 'https://arduino.esp8266.com/stable/package_esp8266com_index.json',
                            },
                            'STM32 Boards': {
                              coreName: 'STMicroelectronics:stm32',
                              url: 'https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json',
                            },
                            'Raspberry Pi Pico': {
                              coreName: 'rp2040:rp2040',
                              url: 'https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json',
                            },
                          };
                          const target = coreMap[pkg.name] || {
                            coreName: pkg.name,
                            url: pkg.url,
                          };
                          handleInstallBoardCore(pkg.name, target.coreName, target.url);
                        }}
                        className={`clay-lib-btn !py-2 !px-4 !text-[11.5px] shrink-0 ${
                          pkg.installed ? 'clay-lib-btn-emerald' : 'clay-lib-btn-primary'
                        }`}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{installingMap[pkg.name]?.progress || 'Mengunduh...'}</span>
                          </>
                        ) : pkg.installed ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            <span>Terpasang</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Install Core</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   CLAYMORPHISM LIBRARY MANAGER MODAL (when opened from TopMenuBar / CommandPalette)
   ============================================================================ */
export interface LibraryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: 'light' | 'dark';
  packagesArduino: any[];
  libSearchQuery: string;
  setLibSearchQuery: (q: string) => void;
  libCategoryFilter: 'Semua' | 'Sensor' | 'Display' | 'IoT' | 'Aktuator';
  setLibCategoryFilter: (cat: 'Semua' | 'Sensor' | 'Display' | 'IoT' | 'Aktuator') => void;
  libStatusFilter: 'all' | 'installed';
  setLibStatusFilter: (s: 'all' | 'installed') => void;
  isSearchingLibs: boolean;
  installingLib: string | null;
  uninstallingMap: Record<string, boolean>;
  projectsList: any[];
  findKnownLibrary: (name: string) => { mainHeader?: string; methods?: any[] } | undefined;
  handleToggleLibraryBlock: (lib: any, install: boolean) => void;
  openLibraryBlocks: (libName: string) => void;
  handleOpenTemplate: (templateName: string, destination?: 'ide' | 'simulator' | 'stay') => void;
}

export const LibraryManagerModal: React.FC<LibraryManagerModalProps> = ({
  isOpen,
  onClose,
  themeMode,
  packagesArduino,
  libSearchQuery,
  setLibSearchQuery,
  libCategoryFilter,
  setLibCategoryFilter,
  libStatusFilter,
  setLibStatusFilter,
  isSearchingLibs,
  installingLib,
  uninstallingMap,
  projectsList,
  findKnownLibrary,
  handleToggleLibraryBlock,
  openLibraryBlocks,
  handleOpenTemplate,
}) => {
  const isLight = themeMode === 'light';
  const installedCount = (packagesArduino || []).filter((p: any) => p.installed).length;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const allItems = useMemo(() => mergeArduinoCatalog(packagesArduino || []), [packagesArduino]);

  const filtered = useMemo(() => {
    const query = libSearchQuery.toLowerCase().trim();
    return allItems.filter((item) => {
      const isInstalled = (packagesArduino || []).some(
        (p: any) => p.name.toLowerCase() === item.name.toLowerCase() && p.installed
      );
      if (libStatusFilter === 'installed' && !isInstalled) return false;
      if (libCategoryFilter !== 'Semua' && item.cat !== libCategoryFilter) return false;
      if (!query) return true;
      const visual = getLibraryVisual(item.name, item.cat);
      const hay = [
        item.name,
        item.displayName || '',
        item.desc || '',
        visual.componentLabel,
        visual.interfaceTag,
        ...(Array.isArray(item.tags) ? item.tags : []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }, [allItems, packagesArduino, libStatusFilter, libCategoryFilter, libSearchQuery]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="clay-lib-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className={`clay-lib-root clay-lib-modal-backdrop ${
            isLight ? 'clay-lib-light' : 'clay-lib-dark'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clay-lib-modal-title"
        >
          <motion.div
            key="clay-lib-modal-window"
            initial={{ opacity: 0, scale: 0.93, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
            onClick={(e) => e.stopPropagation()}
            className="clay-lib-modal-window"
          >
            {/* Header */}
            <div
              className="flex items-start sm:items-center justify-between gap-4 px-5 sm:px-7 pt-5 pb-4 shrink-0"
              style={{
                borderBottom: isLight
                  ? '1px solid rgba(148, 163, 184, 0.22)'
                  : '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-12 h-12 rounded-[18px] flex items-center justify-center text-white shrink-0"
                  style={{
                    background: 'var(--accent-gradient, linear-gradient(145deg, #38bdf8, #0284c7))',
                    boxShadow:
                      '0 10px 20px -6px rgba(var(--accent-rgb, 14, 165, 233), 0.45), inset 3px 4px 8px rgba(255,255,255,0.42)',
                  }}
                >
                  <Package className="w-6 h-6" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      id="clay-lib-modal-title"
                      className={`text-lg font-extrabold tracking-tight ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Arduino &amp; IoT Library Manager
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                        isLight
                          ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      }`}
                    >
                      {installedCount} Aktif di Toolbox
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Pasang library komponen agar blok visual Blockly &amp; header C++ langsung tersedia.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="clay-lib-btn clay-lib-btn-soft !p-2.5 !rounded-2xl shrink-0"
                aria-label="Tutup Library Manager"
              >
                <X className="w-4 h-4" strokeWidth={2.4} />
              </button>
            </div>

            {/* Search & Filters */}
            <div className="px-5 sm:px-7 pt-4 pb-2 flex flex-col md:flex-row md:items-center gap-3 shrink-0">
              <div className="clay-lib-search md:w-80 shrink-0">
                <Search
                  className={`w-4 h-4 ml-3.5 shrink-0 ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                />
                <input
                  type="text"
                  value={libSearchQuery}
                  onChange={(e) => setLibSearchQuery(e.target.value)}
                  aria-label="Cari library" placeholder="Cari DHT11, OLED, Servo, Blynk, RFID..."
                  className={`w-full bg-transparent px-2.5 py-2.5 text-xs font-semibold outline-none ${
                    isLight
                      ? 'text-slate-800 placeholder-slate-400'
                      : 'text-slate-100 placeholder-slate-500'
                  }`}
                />
                {libSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setLibSearchQuery('')}
                    className="mr-2.5 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 flex-1">
                {(['Semua', 'Sensor', 'Display', 'IoT', 'Aktuator'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLibCategoryFilter(cat)}
                    className={`clay-lib-pill ${libCategoryFilter === cat ? 'is-active' : ''}`}
                  >
                    {cat === 'IoT' ? 'IoT & Cloud' : cat}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setLibStatusFilter(libStatusFilter === 'installed' ? 'all' : 'installed')
                  }
                  className={`clay-lib-pill ml-auto ${
                    libStatusFilter === 'installed' ? 'is-emerald' : ''
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                  Terpasang ({installedCount})
                </button>
              </div>
            </div>

            {/* Cards Grid */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4">
              {isSearchingLibs && (
                <div className="text-center py-4 text-xs text-slate-400">
                  Mencari pustaka di indeks Arduino...
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="text-center py-14 space-y-2">
                  <Package className="w-9 h-9 mx-auto text-slate-400 opacity-45" />
                  <p className={`text-sm font-bold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    Tidak ada library yang cocok dengan &ldquo;{libSearchQuery}&rdquo;
                  </p>
                  <p className="text-xs text-slate-400">
                    Coba kata kunci lain atau pilih kategori Semua.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filtered.map((lib) => {
                    const installedPkg = (packagesArduino || []).find(
                      (p: any) =>
                        p.name.toLowerCase() === lib.name.toLowerCase() && p.installed
                    );
                    const known = findKnownLibrary(lib.name);
                    const headerFile = lib.name === 'DHT sensor library' ? 'DHT.h' : known?.mainHeader ||
                      installedPkg?.headers?.[0] ||
                      `${lib.name.replace(/\s+/g, '_')}.h`;
                    const methodCount = lib.name === 'DHT sensor library' ? 3 : lib.name === 'LiquidCrystal_I2C' ? 4 : known?.methods?.length || installedPkg?.parsedApi?.methods?.length || 0;
                    const matchingExample = projectsList.find(
                      (p) =>
                        ((p as any).libraryName || '').toLowerCase() ===
                        lib.name.toLowerCase()
                    );

                    return (
                      <ArduinoLibraryCard
                        key={lib.name}
                        lib={lib}
                        isLight={isLight}
                        installedPkg={installedPkg}
                        isInstalling={installingLib === lib.name}
                        isUninstalling={Boolean(uninstallingMap[lib.name])}
                        headerFile={headerFile}
                        methodCount={methodCount}
                        matchingExample={matchingExample}
                        onInstall={() => handleToggleLibraryBlock(lib, true)}
                        onUninstall={() => handleToggleLibraryBlock(lib, false)}
                        onOpenBlocks={() => {
                          onClose();
                          openLibraryBlocks(lib.name);
                        }}
                        onOpenSimExample={
                          matchingExample
                            ? () => {
                                onClose();
                                handleOpenTemplate(matchingExample.name, 'simulator');
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className="px-5 sm:px-7 py-3.5 flex items-center justify-between gap-3 shrink-0"
              style={{
                borderTop: isLight
                  ? '1px solid rgba(148, 163, 184, 0.22)'
                  : '1px solid rgba(255, 255, 255, 0.07)',
                background: isLight
                  ? 'rgba(255, 255, 255, 0.45)'
                  : 'rgba(10, 14, 24, 0.45)',
              }}
            >
              <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Pustaka yang terpasang langsung tersedia sebagai blok visual di panel kiri Blockly.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="clay-lib-btn clay-lib-btn-primary !py-2 !px-5"
              >
                Selesai
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};


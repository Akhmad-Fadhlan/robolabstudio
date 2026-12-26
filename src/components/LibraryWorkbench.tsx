import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Blocks,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  LayoutGrid,
  List,
  Loader2,
  Package,
  Play,
  Plus,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { ArduinoLogo } from './icons/ArduinoLogo';
import { PythonLogo } from './icons/PythonLogo';
import { IOT_LIBRARY_CATALOG } from '../data/iotLibraryCatalog';
import {
  getBoardCoreVisual,
  getLibraryVisual,
} from '../data/libraryVisuals';
import './LibraryWorkbench.css';

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
);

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
  findKnownLibrary: (name: string) => { mainHeader?: string; methods?: any[]; colour?: string } | undefined;
  handleToggleLibraryBlock: (lib: any, install: boolean) => void;
  openLibraryBlocks: (libName: string) => void;
  handleOpenTemplate: (templateName: string, destination?: 'ide' | 'simulator' | 'stay') => void;
  handleInstallPkg: (type: 'arduino' | 'python', name: string) => void;
  handleUninstallPkg: (type: 'arduino' | 'python', name: string) => void;
  handleInstallBoardCore: (displayName: string, coreName: string, url?: string) => void;
}

interface PreviewBlockItem {
  label: string;
  kind: 'action' | 'value';
  color: string;
}

const BUILTIN_BLOCK_PREVIEWS: Record<string, PreviewBlockItem[]> = {
  'dht sensor library': [
    { label: 'Inisialisasi DHT pin D4 tipe DHT11 / DHT22', kind: 'action', color: '#0284c7' },
    { label: 'Baca Suhu DHT (°C)', kind: 'value', color: '#0d9488' },
    { label: 'Baca Kelembapan DHT (%)', kind: 'value', color: '#0d9488' },
  ],
  liquidcrystal_i2c: [
    { label: 'Inisialisasi LCD I2C alamat 0x27 (16×2)', kind: 'action', color: '#0284c7' },
    { label: 'Atur Kursor LCD kolom 0 baris 0', kind: 'action', color: '#0284c7' },
    { label: 'Cetak Teks di LCD', kind: 'action', color: '#0d9488' },
    { label: 'Bersihkan Layar LCD (Clear)', kind: 'action', color: '#0d9488' },
  ],
  blynk: [
    { label: 'Hubungkan Blynk IoT (Auth, WiFi SSID, Pass)', kind: 'action', color: '#059669' },
    { label: 'Jalankan Blynk.run() di Loop', kind: 'action', color: '#059669' },
    { label: 'Kirim Data ke Virtual Pin V0', kind: 'action', color: '#0284c7' },
    { label: 'Saat Virtual Pin V1 Berubah (BLYNK_WRITE)', kind: 'action', color: '#2563eb' },
  ],
  servo: [
    { label: 'Pasang Servo pada pin D9', kind: 'action', color: '#2563eb' },
    { label: 'Putar Servo ke sudut 90°', kind: 'action', color: '#0284c7' },
    { label: 'Baca Posisi Sudut Servo', kind: 'value', color: '#0d9488' },
  ],
  esp32servo: [
    { label: 'Pasang ESP32 Servo pada pin GPIO 13', kind: 'action', color: '#2563eb' },
    { label: 'Putar ESP32 Servo ke sudut 90°', kind: 'action', color: '#0284c7' },
    { label: 'Lepas Sinyal PWM Servo (Detach)', kind: 'action', color: '#0d9488' },
  ],
};

function getCompatibleBoards(libName: string, cat?: string): string[] {
  const lower = (libName || '').toLowerCase();
  if (lower.includes('esp32') || lower === 'firebaseesp32') return ['ESP32'];
  if (lower.includes('esp8266')) return ['ESP8266'];
  if (cat === 'IoT' || lower.includes('blynk') || lower.includes('pubsub') || lower.includes('websocket')) {
    return ['ESP32', 'ESP8266'];
  }
  return ['Arduino Uno', 'ESP32', 'ESP8266'];
}

function getPreviewBlocks(libName: string, known: any, installedPkg: any): PreviewBlockItem[] {
  const key = (libName || '').toLowerCase();
  if (BUILTIN_BLOCK_PREVIEWS[key]) return BUILTIN_BLOCK_PREVIEWS[key];
  const methods: any[] = known?.methods || installedPkg?.parsedApi?.methods || [];
  const baseColor = known?.colour || '#2563eb';
  if (methods.length > 0) {
    return methods.slice(0, 5).map((m: any) => ({
      label: m.label || `${m.name}(${Array.isArray(m.params) ? m.params.join(', ') : ''})`,
      kind: m.returnType && m.returnType !== 'void' ? 'value' : 'action',
      color: m.returnType && m.returnType !== 'void' ? '#0d9488' : baseColor,
    }));
  }
  return [
    { label: `Inisialisasi ${libName}`, kind: 'action', color: '#2563eb' },
    { label: `Jalankan fungsi utama ${libName}`, kind: 'action', color: '#0d9488' },
  ];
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

function resolveLibraryMeta(lib: any, installedPkg: any, findKnownLibrary: LibraryWorkbenchProps['findKnownLibrary']) {
  const known = findKnownLibrary(lib.name);
  const headerFile =
    lib.name === 'DHT sensor library'
      ? 'DHT.h'
      : known?.mainHeader ||
        installedPkg?.headers?.[0] ||
        `${lib.name.replace(/\s+/g, '_')}.h`;
  const methodCount =
    lib.name === 'DHT sensor library'
      ? 3
      : lib.name === 'LiquidCrystal_I2C'
      ? 4
      : known?.methods?.length || installedPkg?.parsedApi?.methods?.length || 0;
  return { known, headerFile, methodCount };
}

function shortInterfaceLabel(tag: string): string {
  const t = tag || '';
  if (/i2c/i.test(t)) return 'I2C';
  if (/spi/i.test(t)) return 'SPI';
  if (/wi-?fi|mqtt|cloud|https/i.test(t)) return 'WiFi';
  if (/1-wire/i.test(t)) return '1-Wire';
  if (/pwm/i.test(t)) return 'PWM';
  if (/analog|adc/i.test(t)) return 'Analog';
  if (/uart/i.test(t)) return 'UART';
  return t.split(' ')[0] || 'Digital';
}

/* ── Museum-Grade Hardware Library Card (Grid & Compact List) ─────────────── */
interface ArduinoLibCardProps {
  lib: any;
  viewMode: 'grid' | 'list';
  isSelected: boolean;
  installedPkg: any;
  isInstalling: boolean;
  isUninstalling: boolean;
  headerFile: string;
  methodCount: number;
  matchingExample: any;
  onSelect: () => void;
  onInstall: () => void;
  onUninstall: () => void;
  onOpenBlocks: () => void;
  onOpenSimExample?: () => void;
}

const ArduinoLibraryCard: React.FC<ArduinoLibCardProps> = ({
  lib,
  viewMode,
  isSelected,
  installedPkg,
  isInstalling,
  isUninstalling,
  headerFile,
  methodCount,
  matchingExample,
  onSelect,
  onInstall,
  onUninstall,
  onOpenBlocks,
  onOpenSimExample,
}) => {
  const isInstalled = Boolean(installedPkg);
  const visual = getLibraryVisual(lib.name, lib.cat);
  const shortIface = shortInterfaceLabel(visual.interfaceTag);

  if (viewMode === 'list') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`rl-lib-row ${isSelected ? 'is-selected' : ''}`}
      >
        <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-[var(--lib-border)] bg-[var(--lib-surface-subtle)] flex items-center justify-center">
          <img
            src={visual.image}
            alt={visual.componentLabel}
            loading="lazy"
            decoding="async"
            className={`w-full h-full ${visual.imageFit === 'contain' ? 'object-contain p-1' : 'object-cover'}`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[14px] font-bold tracking-tight truncate text-[var(--lib-text)]">
              {lib.displayName || lib.name}
            </h3>
            <span className="text-[11px] font-mono text-[var(--lib-text-muted)]">
              v{lib.version || '1.0.0'}
            </span>
            {isInstalled ? (
              <span className="rl-lib-badge-installed !shadow-none !py-0.5 !text-[10.5px]">
                <Check className="w-3 h-3" strokeWidth={2.8} />
                Terpasang
              </span>
            ) : (
              <span className="rl-chip !py-0.5 !text-[10.5px]">{shortIface}</span>
            )}
          </div>
          <p className="text-[12px] text-[var(--lib-text-muted)] truncate mt-0.5">{lib.desc}</p>
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0 text-[11.5px] font-mono text-[var(--lib-text-muted)]">
          <span>#include &lt;{headerFile}&gt;</span>
          {methodCount > 0 && <span>· {methodCount} Blok</span>}
        </div>

        <div
          className="flex items-center gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {matchingExample && onOpenSimExample && (
            <button
              type="button"
              onClick={onOpenSimExample}
              title={`Uji simulasi ${matchingExample.name}`}
              aria-label={`Uji simulasi ${matchingExample.name}`}
              className="rl-btn rl-btn-icon !w-8 !h-8"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
          {isInstalled ? (
            <>
              <button
                type="button"
                onClick={onOpenBlocks}
                className="rl-btn rl-btn-installed !h-8 !px-3 !text-[12px]"
              >
                Buka Blok
              </button>
              <button
                type="button"
                disabled={isUninstalling}
                onClick={onUninstall}
                title={`Copot ${lib.name}`}
                aria-label={`Copot ${lib.name}`}
                className="rl-btn rl-btn-danger-icon !w-8 !h-8"
              >
                {isUninstalling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isInstalling}
              onClick={onInstall}
              className="rl-btn rl-btn-primary !h-8 !px-3.5 !text-[12px]"
            >
              {isInstalling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Memasang…</span>
                </>
              ) : (
                <span>Pasang</span>
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`rl-lib-card group ${isSelected ? 'is-selected' : ''}`}
    >
      {/* Clean Studio Hardware Showcase — Single Delicate Corner Badge */}
      <div className={`rl-lib-stage ${visual.imageFit === 'contain' ? 'is-light-pad' : ''}`}>
        <img
          src={visual.image}
          alt={visual.componentLabel}
          loading="lazy"
          decoding="async"
          className={`rl-lib-photo ${visual.imageFit === 'contain' ? 'object-contain p-4' : 'object-cover'}`}
        />

        <div className="absolute top-3 right-3">
          {isInstalled ? (
            <span className="rl-lib-badge-installed">
              <Check className="w-3 h-3" strokeWidth={2.8} />
              Terpasang
            </span>
          ) : (
            <span className="rl-lib-badge-tag">{shortIface}</span>
          )}
        </div>
      </div>

      {/* Crisp 3-Layer Card Content */}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[14.5px] font-bold tracking-tight leading-snug text-[var(--lib-text)] truncate">
            {lib.displayName || lib.name}
          </h3>
          <span className="text-[11px] font-mono text-[var(--lib-text-muted)] shrink-0">
            v{lib.version || '1.0.0'}
          </span>
        </div>

        <p className="text-[12.5px] leading-relaxed text-[var(--lib-text-muted)] mt-1.5 line-clamp-2 min-h-[38px]">
          {lib.desc}
        </p>

        {/* Quiet Technical Metadata Line */}
        <div className="flex items-center gap-1.5 text-[11.5px] font-mono text-[var(--lib-text-muted)] mt-3 mb-4 truncate">
          <span className="truncate">#include &lt;{headerFile}&gt;</span>
          {methodCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans font-medium shrink-0">{methodCount} Blok</span>
            </>
          )}
        </div>

        {/* Clean Action Footer */}
        <div
          className="mt-auto flex items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {isInstalled ? (
            <button
              type="button"
              onClick={onOpenBlocks}
              className="rl-btn rl-btn-installed flex-1"
            >
              <span>Buka Blok</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isInstalling}
              onClick={onInstall}
              className="rl-btn rl-btn-primary flex-1"
            >
              {isInstalling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Memasang…</span>
                </>
              ) : (
                <span>Pasang</span>
              )}
            </button>
          )}

          {matchingExample && onOpenSimExample ? (
            <button
              type="button"
              onClick={onOpenSimExample}
              title={`Uji simulasi: ${matchingExample.name}`}
              aria-label={`Uji simulasi ${matchingExample.name}`}
              className="rl-btn rl-btn-icon shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          ) : isInstalled ? (
            <button
              type="button"
              disabled={isUninstalling}
              onClick={onUninstall}
              title={`Copot ${lib.name}`}
              aria-label={`Copot ${lib.name}`}
              className="rl-btn rl-btn-danger-icon shrink-0"
            >
              {isUninstalling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSelect}
              title="Lihat detail & pratinjau blok"
              aria-label={`Lihat detail ${lib.name}`}
              className="rl-btn rl-btn-icon shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

/* ── Slide-Over Detail Inspector Drawer ───────────────────────────────────── */
interface LibraryInspectorDrawerProps {
  lib: any | null;
  installedPkg: any;
  isInstalling: boolean;
  isUninstalling: boolean;
  headerFile: string;
  known: any;
  matchingExample: any;
  onClose: () => void;
  onInstall: () => void;
  onUninstall: () => void;
  onOpenBlocks: () => void;
  onOpenSimExample?: () => void;
}

const LibraryInspectorDrawer: React.FC<LibraryInspectorDrawerProps> = ({
  lib,
  installedPkg,
  isInstalling,
  isUninstalling,
  headerFile,
  known,
  matchingExample,
  onClose,
  onInstall,
  onUninstall,
  onOpenBlocks,
  onOpenSimExample,
}) => {
  const [copiedHeader, setCopiedHeader] = useState(false);

  useEffect(() => {
    setCopiedHeader(false);
  }, [lib?.name]);

  useEffect(() => {
    if (!lib) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lib, onClose]);

  const visual = lib ? getLibraryVisual(lib.name, lib.cat) : null;
  const isInstalled = Boolean(installedPkg);
  const boards = lib ? getCompatibleBoards(lib.name, lib.cat) : [];
  const previewBlocks = lib ? getPreviewBlocks(lib.name, known, installedPkg) : [];
  const includeSnippet = `#include <${headerFile}>`;

  const handleCopyHeader = () => {
    navigator.clipboard?.writeText(includeSnippet).catch(() => {});
    setCopiedHeader(true);
    setTimeout(() => setCopiedHeader(false), 1800);
  };

  return (
    <AnimatePresence>
      {lib && visual && (
        <>
          <motion.div
            key="rl-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="rl-drawer-backdrop"
            aria-hidden="true"
          />
          <motion.aside
            key="rl-drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Detail library ${lib.displayName || lib.name}`}
            className="rl-drawer-panel"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--lib-border)] shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="rl-chip">
                  {lib.cat === 'IoT' ? 'IoT & Cloud' : lib.cat || 'Core'} · {shortInterfaceLabel(visual.interfaceTag)}
                </span>
                {isInstalled && (
                  <span className="rl-lib-badge-installed !shadow-none">
                    <Check className="w-3 h-3" strokeWidth={2.8} />
                    Terpasang
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel detail"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--lib-text-muted)] hover:text-[var(--lib-text)] hover:bg-[var(--lib-surface-subtle)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Inspector Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Large Studio Hardware Showcase */}
              <div className={`rl-lib-stage rounded-xl border border-[var(--lib-border)] ${visual.imageFit === 'contain' ? 'is-light-pad' : ''}`}>
                <img
                  src={visual.image}
                  alt={visual.componentLabel}
                  className={`w-full h-full ${visual.imageFit === 'contain' ? 'object-contain p-5' : 'object-cover'}`}
                />
              </div>

              {/* Title & Author */}
              <div>
                <h3 className="text-[19px] font-bold tracking-tight text-[var(--lib-text)] leading-snug">
                  {lib.displayName || lib.name}
                </h3>
                <div className="flex items-center gap-2 mt-1 flex-wrap text-[12px] text-[var(--lib-text-muted)]">
                  <span>oleh {lib.author || 'Arduino Community'}</span>
                  <span>·</span>
                  <span className="font-mono">v{lib.version || '1.0.0'}</span>
                  {lib.githubUrl && (
                    <>
                      <span>·</span>
                      <a
                        href={lib.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:underline text-[var(--lib-accent)] font-medium"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </>
                  )}
                </div>

                <p className="text-[13px] leading-relaxed text-[var(--lib-text-secondary)] mt-3">
                  {lib.desc}
                </p>

                <p className="text-[12px] text-[var(--lib-text-muted)] mt-2">
                  <strong className="text-[var(--lib-text-secondary)] font-semibold">Cocok untuk:</strong>{' '}
                  {visual.useCase}
                </p>

                {/* Compatible Boards */}
                <div className="flex items-center gap-1.5 flex-wrap mt-3">
                  {boards.map((b) => (
                    <span key={b} className="rl-chip">
                      <Cpu className="w-3 h-3 opacity-70" />
                      {b}
                    </span>
                  ))}
                  <span className="rl-chip">{visual.level}</span>
                </div>
              </div>

              {/* C++ Header Snippet */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-[var(--lib-text-secondary)]">
                  Header C++
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--lib-border)] bg-[var(--lib-code-bg)]">
                  <code className="text-[12.5px] font-mono text-[var(--lib-text)] truncate">
                    {includeSnippet}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyHeader}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-semibold border border-[var(--lib-border-strong)] bg-[var(--lib-surface)] text-[var(--lib-text-secondary)] hover:text-[var(--lib-text)] transition cursor-pointer shrink-0"
                  >
                    {copiedHeader ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Authentic Blockly Block Previews */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--lib-text-secondary)]">
                    Pratinjau Blok Blockly ({previewBlocks.length} Blok)
                  </span>
                </div>
                <div className="space-y-2">
                  {previewBlocks.map((blk, idx) => (
                    <div
                      key={`${blk.label}-${idx}`}
                      className="rl-block-pill"
                      style={{ backgroundColor: blk.color }}
                    >
                      <Blocks className="w-3.5 h-3.5 shrink-0 opacity-90" />
                      <span className="truncate flex-1">{blk.label}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/20 shrink-0">
                        {blk.kind === 'value' ? 'Nilai' : 'Aksi'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommended Simulator Project */}
              {matchingExample && onOpenSimExample && (
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-[var(--lib-text-secondary)]">
                    Rekomendasi Proyek
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSimExample}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border border-[var(--lib-border-strong)] bg-[var(--lib-surface-subtle)] hover:border-[var(--lib-accent)] text-left transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Play className="w-4 h-4 text-[var(--lib-accent)] shrink-0" />
                      <span className="text-[12.5px] font-semibold text-[var(--lib-text)] truncate">
                        {matchingExample.name} — Uji di Simulator
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--lib-text-muted)] group-hover:translate-x-0.5 transition shrink-0" />
                  </button>
                </div>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="px-5 py-4 border-t border-[var(--lib-border)] bg-[var(--lib-surface)] flex items-center gap-2.5 shrink-0">
              {isInstalled && (
                <button
                  type="button"
                  disabled={isUninstalling}
                  onClick={onUninstall}
                  title={`Copot ${lib.name}`}
                  aria-label={`Copot ${lib.name}`}
                  className="rl-btn rl-btn-danger-icon !w-10 !h-10 shrink-0"
                >
                  {isUninstalling ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              )}

              {isInstalled ? (
                <button
                  type="button"
                  onClick={onOpenBlocks}
                  className="rl-btn rl-btn-primary flex-1 !h-10 !text-[13px]"
                >
                  <Code2 className="w-4 h-4" />
                  <span>Buka di Blockly</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isInstalling}
                  onClick={onInstall}
                  className="rl-btn rl-btn-primary flex-1 !h-10 !text-[13px]"
                >
                  {isInstalling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memasang Library…</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Pasang Library</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedLibName, setSelectedLibName] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Keyboard shortcut: `/` or `Ctrl+K` / `Cmd+K` focuses library search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === '/' && !isTyping) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const installedArduinoCount = (packages.arduino || []).filter((p: any) => p.installed).length;
  const installedPythonCount = (packages.python || []).filter((p: any) => p.installed).length;
  const installedBoardsCount = (packages.boards || []).filter((b: any) => b.installed).length;

  const allArduinoItems = useMemo(
    () => mergeArduinoCatalog(packages.arduino || []),
    [packages.arduino]
  );

  const selectedArduinoLib = useMemo(
    () => (selectedLibName ? allArduinoItems.find((i) => i.name === selectedLibName) || null : null),
    [allArduinoItems, selectedLibName]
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

  // Resolve selected library metadata for Slide-Over Inspector Drawer
  const selectedInstalledPkg = selectedArduinoLib
    ? (packages.arduino || []).find(
        (p: any) => p.name.toLowerCase() === selectedArduinoLib.name.toLowerCase() && p.installed
      )
    : null;
  const selectedMeta = selectedArduinoLib
    ? resolveLibraryMeta(selectedArduinoLib, selectedInstalledPkg, findKnownLibrary)
    : null;
  const selectedExample = selectedArduinoLib
    ? projectsList.find(
        (p) => ((p as any).libraryName || '').toLowerCase() === selectedArduinoLib.name.toLowerCase()
      )
    : null;

  return (
    <div
      className={`rl-lib-root absolute inset-0 overflow-y-auto ${
        isLight ? 'rl-lib-light' : 'rl-lib-dark'
      }`}
    >
      {/* ── COMPACT EDITORIAL HEADER ──────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-6 pb-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-[22px] font-bold tracking-tight text-[var(--lib-text)]">
                Library &amp; Komponen
              </h2>
              <span className="rl-chip font-medium">
                {installedArduinoCount} Terpasang · {allArduinoItems.length} Modul
              </span>
            </div>
            <p className="text-[13px] text-[var(--lib-text-muted)] mt-1">
              Pasang modul sensor, layar, dan aktuator siap pakai untuk Blockly &amp; C++.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Segmented Tab Bar */}
            <div className="rl-lib-segment" role="tablist" aria-label="Jenis paket">
              {(
                [
                  {
                    id: 'arduino',
                    label: 'Arduino & IoT',
                    count: installedArduinoCount,
                    icon: <ArduinoLogo className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'python',
                    label: 'Python',
                    count: installedPythonCount,
                    icon: <PythonLogo className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'boards',
                    label: 'Board Cores',
                    count: installedBoardsCount,
                    icon: <Cpu className="w-3.5 h-3.5" />,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={pkgTab === tab.id}
                  onClick={() => {
                    setPkgTab(tab.id);
                    if (tab.id !== 'arduino') setSelectedLibName(null);
                  }}
                  className={`rl-lib-segment-btn ${pkgTab === tab.id ? 'is-active' : ''}`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  <span className="text-[11px] font-mono opacity-65">{tab.count}</span>
                </button>
              ))}
            </div>

            {pkgTab === 'arduino' && (
              <button
                type="button"
                onClick={() => setShowCustomGithubForm((prev) => !prev)}
                className={`rl-btn !h-[38px] !px-3.5 ${
                  showCustomGithubForm ? 'rl-btn-primary' : 'rl-btn-outline'
                }`}
              >
                <GitHubMark className="w-3.5 h-3.5" />
                <span>Impor GitHub</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── STICKY SEARCH & FILTER COMMAND BAR ────────────────────────────── */}
      <div className="rl-lib-sticky">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3 flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="rl-lib-search w-full sm:w-72 lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[var(--lib-text-muted)] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Cari paket"
              placeholder={
                pkgTab === 'arduino'
                  ? 'Cari sensor, OLED, servo, I2C…'
                  : pkgTab === 'python'
                  ? 'Cari paket Python (numpy, paho)…'
                  : 'Cari board core (ESP32, AVR, Pico)…'
              }
              value={pkgSearch}
              onChange={(e) => setPkgSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] text-[var(--lib-text)] placeholder:text-[var(--lib-text-muted)] outline-none"
            />
            {pkgSearch ? (
              <button
                type="button"
                onClick={() => setPkgSearch('')}
                className="p-0.5 rounded text-[var(--lib-text-muted)] hover:text-[var(--lib-text)] cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="rl-lib-kbd shrink-0">/</kbd>
            )}
          </div>

          {/* Category Filters (Arduino or Python) */}
          {pkgTab === 'arduino' && (
            <div className="flex items-center gap-1 overflow-x-auto py-0.5 flex-1 min-w-[200px]">
              {(['Semua', 'Sensor', 'Display', 'IoT', 'Aktuator'] as const).map((cat) => {
                const active = libCategoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLibCategoryFilter(cat)}
                    className={`rl-lib-cat-pill ${active ? 'is-active' : ''}`}
                  >
                    <span>{cat === 'IoT' ? 'IoT & Cloud' : cat}</span>
                    <span className="text-[10.5px] font-mono opacity-65">
                      {arduinoCategoryCounts[cat] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {pkgTab === 'python' && (
            <div className="flex items-center gap-1 overflow-x-auto py-0.5 flex-1 min-w-[200px]">
              {pythonCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPyCategoryFilter(cat)}
                  className={`rl-lib-cat-pill ${pyCategoryFilter === cat ? 'is-active' : ''}`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Right Controls: Status Toggle + View Density */}
          {pkgTab === 'arduino' && (
            <div className="flex items-center gap-2 ml-auto shrink-0">
              <div className="rl-lib-segment !p-[2px]">
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('all')}
                  className={`rl-lib-segment-btn !py-1 !px-2.5 !text-[12px] ${
                    libStatusFilter === 'all' ? 'is-active' : ''
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('installed')}
                  className={`rl-lib-segment-btn !py-1 !px-2.5 !text-[12px] ${
                    libStatusFilter === 'installed' ? 'is-active' : ''
                  }`}
                >
                  Terpasang
                </button>
              </div>

              <div className="rl-lib-segment !p-[2px]" role="group" aria-label="Mode tampilan">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Tampilan Grid"
                  aria-label="Tampilan Grid"
                  className={`rl-lib-segment-btn !p-1.5 ${viewMode === 'grid' ? 'is-active' : ''}`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Tampilan Daftar Kompak"
                  aria-label="Tampilan Daftar Kompak"
                  className={`rl-lib-segment-btn !p-1.5 ${viewMode === 'list' ? 'is-active' : ''}`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {pkgTab === 'python' && pipFeedback && (
            <span
              role="status"
              className="rl-lib-badge-installed !shadow-none ml-auto font-mono"
            >
              <Check className="w-3.5 h-3.5" />
              {pipFeedback}
            </span>
          )}
        </div>
      </div>

      {/* ── MAIN CONTENT AREA ─────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 pb-14 space-y-5">
        {/* Optional Custom GitHub Importer Bar */}
        <AnimatePresence>
          {pkgTab === 'arduino' && showCustomGithubForm && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="rounded-2xl border border-[var(--lib-border-strong)] bg-[var(--lib-surface)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div className="text-[13.5px] font-bold text-[var(--lib-text)]">
                  Impor Library Arduino dari URL GitHub
                </div>
                <p className="text-[12px] text-[var(--lib-text-muted)] mt-0.5">
                  Tempel tautan repositori seperti{' '}
                  <code className="font-mono text-[var(--lib-text-secondary)]">
                    https://github.com/adafruit/DHT-sensor-library
                  </code>
                </p>
              </div>
              <div className="flex items-center gap-2 md:w-[420px]">
                <div className="rl-lib-search flex-1">
                  <input
                    type="text"
                    value={customGithubUrlInput}
                    onChange={(e) => setCustomGithubUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCustomGithubRepo();
                    }}
                    placeholder="https://github.com/owner/library-name"
                    className="w-full bg-transparent text-[12px] font-mono text-[var(--lib-text)] placeholder:text-[var(--lib-text-muted)] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomGithubRepo}
                  className="rl-btn rl-btn-primary shrink-0"
                >
                  Pasang
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── TAB 1: ARDUINO & IOT LIBRARIES ─────────────────────────────── */}
        {pkgTab === 'arduino' && (
          <>
            {filteredArduino.length === 0 ? (
              <div className="rounded-2xl border border-[var(--lib-border)] bg-[var(--lib-surface)] text-center py-16 px-4 space-y-2">
                <Package className="w-9 h-9 mx-auto text-[var(--lib-text-muted)] opacity-45" />
                <p className="text-[15px] font-bold text-[var(--lib-text)]">
                  Tidak ada library yang cocok dengan filter ini
                </p>
                <p className="text-[12.5px] text-[var(--lib-text-muted)] max-w-md mx-auto">
                  Coba kata kunci lain (misalnya DHT11, OLED, Servo, RFID) atau impor langsung melalui tombol Impor GitHub.
                </p>
              </div>
            ) : viewMode === 'list' ? (
              <div className="space-y-2.5">
                {filteredArduino.map((lib) => {
                  const installedPkg = (packages.arduino || []).find(
                    (p: any) => p.name.toLowerCase() === lib.name.toLowerCase() && p.installed
                  );
                  const { headerFile, methodCount } = resolveLibraryMeta(lib, installedPkg, findKnownLibrary);
                  const matchingExample = projectsList.find(
                    (p) => ((p as any).libraryName || '').toLowerCase() === lib.name.toLowerCase()
                  );
                  return (
                    <ArduinoLibraryCard
                      key={lib.name}
                      lib={lib}
                      viewMode="list"
                      isSelected={selectedLibName === lib.name}
                      installedPkg={installedPkg}
                      isInstalling={installingLib === lib.name}
                      isUninstalling={Boolean(uninstallingMap[lib.name])}
                      headerFile={headerFile}
                      methodCount={methodCount}
                      matchingExample={matchingExample}
                      onSelect={() => setSelectedLibName(lib.name)}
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
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredArduino.map((lib) => {
                  const installedPkg = (packages.arduino || []).find(
                    (p: any) => p.name.toLowerCase() === lib.name.toLowerCase() && p.installed
                  );
                  const { headerFile, methodCount } = resolveLibraryMeta(lib, installedPkg, findKnownLibrary);
                  const matchingExample = projectsList.find(
                    (p) => ((p as any).libraryName || '').toLowerCase() === lib.name.toLowerCase()
                  );
                  return (
                    <ArduinoLibraryCard
                      key={lib.name}
                      lib={lib}
                      viewMode="grid"
                      isSelected={selectedLibName === lib.name}
                      installedPkg={installedPkg}
                      isInstalling={installingLib === lib.name}
                      isUninstalling={Boolean(uninstallingMap[lib.name])}
                      headerFile={headerFile}
                      methodCount={methodCount}
                      matchingExample={matchingExample}
                      onSelect={() => setSelectedLibName(lib.name)}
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
          </>
        )}

        {/* ── TAB 2: PYTHON PIP PACKAGES ─────────────────────────────────── */}
        {pkgTab === 'python' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-[var(--lib-border)] bg-[var(--lib-surface)] text-[12.5px] text-[var(--lib-text-secondary)]">
              <Terminal className="w-4 h-4 text-[var(--lib-accent)] shrink-0" />
              <span>
                {desktopPython
                  ? 'Paket di bawah dapat dipasang langsung ke environment Python lokal yang terhubung dengan RoboLab Desktop.'
                  : 'Mode Web: Klik tombol "Salin pip" untuk menyalin perintah instalasi ke terminal Python lokal Anda.'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredPython.map((pkg: any) => (
                <div
                  key={pkg.name}
                  className="rl-lib-card !cursor-default p-4 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl border border-[var(--lib-border)] bg-[var(--lib-surface-subtle)] flex items-center justify-center shrink-0">
                        <PythonLogo className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-bold font-mono text-[var(--lib-text)] truncate">
                          {pkg.name}
                        </h3>
                        <div className="text-[11.5px] text-[var(--lib-text-muted)]">
                          {pkg.category || 'Python'}
                          {pkg.version ? ` · v${pkg.version}` : ''}
                        </div>
                      </div>
                    </div>
                    {pkg.installed && (
                      <span className="rl-lib-badge-installed !shadow-none shrink-0">
                        <Check className="w-3 h-3" strokeWidth={2.8} />
                        Terpasang
                      </span>
                    )}
                  </div>

                  <p className="text-[12.5px] leading-relaxed text-[var(--lib-text-muted)] mt-3 mb-4 flex-1">
                    {pkg.desc}
                  </p>

                  <div className="pt-3 border-t border-[var(--lib-border)] flex items-center justify-between gap-2">
                    <code className="rl-chip font-mono truncate max-w-[180px]">
                      pip install {pkg.name}
                    </code>
                    {pkg.installed ? (
                      <button
                        type="button"
                        disabled={uninstallingMap[pkg.name]}
                        onClick={() => handleUninstallPkg('python', pkg.name)}
                        className="rl-btn rl-btn-outline !h-8 !px-3 !text-[12px]"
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
                        className="rl-btn rl-btn-primary !h-8 !px-3.5 !text-[12px] shrink-0"
                      >
                        {installingMap[pkg.name]?.loading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{installingMap[pkg.name]?.progress || 'Mengunduh…'}</span>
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
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 3: BOARD CORES (MCU) ───────────────────────────────────── */}
        {pkgTab === 'boards' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredBoards.map((pkg: any) => {
              const coreVis = getBoardCoreVisual(pkg.name);
              const isLoading = Boolean(installingMap[pkg.name]?.loading);
              return (
                <div
                  key={pkg.name}
                  className="rl-lib-card !cursor-default group"
                >
                  <div className="rl-lib-stage is-light-pad">
                    <img
                      src={coreVis.image}
                      alt={pkg.name}
                      loading="lazy"
                      className="rl-lib-photo object-contain p-4"
                    />
                    <div className="absolute top-3 right-3">
                      {pkg.installed ? (
                        <span className="rl-lib-badge-installed">
                          <Check className="w-3 h-3" strokeWidth={2.8} />
                          Core Aktif
                        </span>
                      ) : (
                        <span className="rl-lib-badge-tag">{coreVis.badge}</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[14.5px] font-bold tracking-tight text-[var(--lib-text)] truncate">
                        {pkg.name}
                      </h3>
                      <span className="text-[11px] font-mono text-[var(--lib-text-muted)] shrink-0">
                        v{pkg.version}
                      </span>
                    </div>
                    <div className="text-[12px] font-medium text-[var(--lib-accent)] mt-0.5">
                      {coreVis.chip}
                    </div>

                    <p className="text-[12.5px] leading-relaxed text-[var(--lib-text-muted)] mt-2 mb-4 flex-1">
                      {pkg.desc}
                    </p>

                    <div className="pt-3 border-t border-[var(--lib-border)] flex items-center justify-between gap-3">
                      <span
                        className="text-[11px] font-mono text-[var(--lib-text-muted)] truncate"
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
                              url: 'https://espressif.github.io/arduino-esp32/package_esp32_index.json',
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
                        className={`rl-btn !h-8 !px-3.5 !text-[12px] shrink-0 ${
                          pkg.installed ? 'rl-btn-installed' : 'rl-btn-primary'
                        }`}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{installingMap[pkg.name]?.progress || 'Mengunduh…'}</span>
                          </>
                        ) : pkg.installed ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                            <span>Terpasang</span>
                          </>
                        ) : (
                          <span>Install Core</span>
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

      {/* ── SLIDE-OVER DETAIL INSPECTOR DRAWER ────────────────────────────── */}
      <LibraryInspectorDrawer
        lib={selectedArduinoLib}
        installedPkg={selectedInstalledPkg}
        isInstalling={Boolean(selectedArduinoLib && installingLib === selectedArduinoLib.name)}
        isUninstalling={Boolean(selectedArduinoLib && uninstallingMap[selectedArduinoLib.name])}
        headerFile={selectedMeta?.headerFile || ''}
        known={selectedMeta?.known}
        matchingExample={selectedExample}
        onClose={() => setSelectedLibName(null)}
        onInstall={() => selectedArduinoLib && handleToggleLibraryBlock(selectedArduinoLib, true)}
        onUninstall={() => selectedArduinoLib && handleToggleLibraryBlock(selectedArduinoLib, false)}
        onOpenBlocks={() => {
          if (selectedArduinoLib) {
            const name = selectedArduinoLib.name;
            setSelectedLibName(null);
            openLibraryBlocks(name);
          }
        }}
        onOpenSimExample={
          selectedExample
            ? () => {
                setSelectedLibName(null);
                handleOpenTemplate(selectedExample.name, 'simulator');
              }
            : undefined
        }
      />
    </div>
  );
};

/* ============================================================================
   REFINED LIBRARY MANAGER MODAL (opened from TopMenuBar / CommandPalette)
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
  findKnownLibrary: (name: string) => { mainHeader?: string; methods?: any[]; colour?: string } | undefined;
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
  const [selectedModalLib, setSelectedModalLib] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSelectedModalLib(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (selectedModalLib) {
          setSelectedModalLib(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, selectedModalLib]);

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
          key="rl-lib-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className={`rl-lib-root rl-modal-backdrop ${isLight ? 'rl-lib-light' : 'rl-lib-dark'}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rl-lib-modal-title"
        >
          <motion.div
            key="rl-lib-modal-window"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="rl-modal-window"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--lib-border)] bg-[var(--lib-surface)] shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3
                    id="rl-lib-modal-title"
                    className="text-[16px] font-bold tracking-tight text-[var(--lib-text)]"
                  >
                    Library &amp; Komponen
                  </h3>
                  <span className="rl-chip">
                    {installedCount} Terpasang · {allItems.length} Modul
                  </span>
                </div>
                <p className="text-[12px] text-[var(--lib-text-muted)] mt-0.5">
                  Pasang pustaka sensor, layar, dan aktuator agar blok visual Blockly &amp; header C++ langsung aktif.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Library Manager"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--lib-text-muted)] hover:text-[var(--lib-text)] hover:bg-[var(--lib-surface-subtle)] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Search & Category Bar */}
            <div className="px-6 py-3 border-b border-[var(--lib-border)] bg-[var(--lib-surface)] flex flex-wrap items-center gap-3 shrink-0">
              <div className="rl-lib-search w-full sm:w-72 shrink-0">
                <Search className="w-4 h-4 text-[var(--lib-text-muted)] shrink-0" />
                <input
                  type="text"
                  value={libSearchQuery}
                  onChange={(e) => setLibSearchQuery(e.target.value)}
                  aria-label="Cari library"
                  placeholder="Cari DHT11, OLED, Servo, Blynk…"
                  className="w-full bg-transparent text-[12.5px] text-[var(--lib-text)] placeholder:text-[var(--lib-text-muted)] outline-none"
                />
                {libSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setLibSearchQuery('')}
                    className="p-0.5 text-[var(--lib-text-muted)] hover:text-[var(--lib-text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto flex-1">
                {(['Semua', 'Sensor', 'Display', 'IoT', 'Aktuator'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLibCategoryFilter(cat)}
                    className={`rl-lib-cat-pill ${libCategoryFilter === cat ? 'is-active' : ''}`}
                  >
                    {cat === 'IoT' ? 'IoT & Cloud' : cat}
                  </button>
                ))}
              </div>

              <div className="rl-lib-segment !p-[2px] shrink-0">
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('all')}
                  className={`rl-lib-segment-btn !py-1 !px-2.5 !text-[12px] ${
                    libStatusFilter === 'all' ? 'is-active' : ''
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setLibStatusFilter('installed')}
                  className={`rl-lib-segment-btn !py-1 !px-2.5 !text-[12px] ${
                    libStatusFilter === 'installed' ? 'is-active' : ''
                  }`}
                >
                  Terpasang
                </button>
              </div>
            </div>

            {/* Modal Cards Grid */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {isSearchingLibs && (
                <div className="text-center py-3 text-[12px] text-[var(--lib-text-muted)]">
                  Mencari pustaka di indeks Arduino…
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="text-center py-14 space-y-2">
                  <Package className="w-9 h-9 mx-auto text-[var(--lib-text-muted)] opacity-45" />
                  <p className="text-[14px] font-bold text-[var(--lib-text)]">
                    Tidak ada library yang cocok dengan &ldquo;{libSearchQuery}&rdquo;
                  </p>
                  <p className="text-[12px] text-[var(--lib-text-muted)]">
                    Coba kata kunci lain atau pilih kategori Semua.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filtered.map((lib) => {
                    const installedPkg = (packagesArduino || []).find(
                      (p: any) => p.name.toLowerCase() === lib.name.toLowerCase() && p.installed
                    );
                    const { headerFile, methodCount } = resolveLibraryMeta(lib, installedPkg, findKnownLibrary);
                    const matchingExample = projectsList.find(
                      (p) => ((p as any).libraryName || '').toLowerCase() === lib.name.toLowerCase()
                    );
                    return (
                      <ArduinoLibraryCard
                        key={lib.name}
                        lib={lib}
                        viewMode="grid"
                        isSelected={selectedModalLib === lib.name}
                        installedPkg={installedPkg}
                        isInstalling={installingLib === lib.name}
                        isUninstalling={Boolean(uninstallingMap[lib.name])}
                        headerFile={headerFile}
                        methodCount={methodCount}
                        matchingExample={matchingExample}
                        onSelect={() => setSelectedModalLib(lib.name)}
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

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-[var(--lib-border)] bg-[var(--lib-surface)] flex items-center justify-between gap-3 shrink-0">
              <span className="text-[12px] text-[var(--lib-text-muted)]">
                Library yang terpasang langsung tersedia sebagai blok visual di panel kiri Blockly.
              </span>
              <button type="button" onClick={onClose} className="rl-btn rl-btn-primary !px-5">
                Selesai
              </button>
            </div>
          </motion.div>

          {/* Detail Inspector Drawer inside Modal */}
          {(() => {
            const modalLibObj = selectedModalLib
              ? allItems.find((i) => i.name === selectedModalLib) || null
              : null;
            const modalInstalled = modalLibObj
              ? (packagesArduino || []).find(
                  (p: any) => p.name.toLowerCase() === modalLibObj.name.toLowerCase() && p.installed
                )
              : null;
            const modalMeta = modalLibObj
              ? resolveLibraryMeta(modalLibObj, modalInstalled, findKnownLibrary)
              : null;
            const modalExample = modalLibObj
              ? projectsList.find(
                  (p) => ((p as any).libraryName || '').toLowerCase() === modalLibObj.name.toLowerCase()
                )
              : null;
            return (
              <LibraryInspectorDrawer
                lib={modalLibObj}
                installedPkg={modalInstalled}
                isInstalling={Boolean(modalLibObj && installingLib === modalLibObj.name)}
                isUninstalling={Boolean(modalLibObj && uninstallingMap[modalLibObj.name])}
                headerFile={modalMeta?.headerFile || ''}
                known={modalMeta?.known}
                matchingExample={modalExample}
                onClose={() => setSelectedModalLib(null)}
                onInstall={() => modalLibObj && handleToggleLibraryBlock(modalLibObj, true)}
                onUninstall={() => modalLibObj && handleToggleLibraryBlock(modalLibObj, false)}
                onOpenBlocks={() => {
                  if (modalLibObj) {
                    const name = modalLibObj.name;
                    setSelectedModalLib(null);
                    onClose();
                    openLibraryBlocks(name);
                  }
                }}
                onOpenSimExample={
                  modalExample
                    ? () => {
                        setSelectedModalLib(null);
                        onClose();
                        handleOpenTemplate(modalExample.name, 'simulator');
                      }
                    : undefined
                }
              />
            );
          })()}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

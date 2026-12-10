import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Cpu,
  Gauge,
  GraduationCap,
  Layers,
  Search,
  Settings2,
  Star,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { LangCode } from '../i18n';
import {
  type BoardAccent,
  type BoardCatalogItem,
  type BoardCategory,
  findBoardByValue,
  getBoardValueForMode,
  getBoardsForMode,
} from '../data/boardsCatalog';
import { BoardDetail } from './BoardDetail';
import './BoardSelectorModal.css';

interface BoardSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedBoard: string;
  onSelectBoard: (boardValue: string) => void;
  mode?: 'ide' | 'simulator';
  themeMode: 'light' | 'dark';
  language?: LangCode;
  onOpenBoardManager?: () => void;
}

const ACCENT_BADGE_STYLES: Record<BoardAccent, { bg: string; text: string }> = {
  indigo: { bg: 'linear-gradient(145deg, #6366f1, #4f46e5)', text: '#ffffff' },
  sky: { bg: 'linear-gradient(145deg, #38bdf8, #0284c7)', text: '#ffffff' },
  teal: { bg: 'linear-gradient(145deg, #14b8a6, #0d9488)', text: '#ffffff' },
  emerald: { bg: 'linear-gradient(145deg, #10b981, #059669)', text: '#ffffff' },
  amber: { bg: 'linear-gradient(145deg, #f59e0b, #d97706)', text: '#ffffff' },
  violet: { bg: 'linear-gradient(145deg, #8b5cf6, #7c3aed)', text: '#ffffff' },
  rose: { bg: 'linear-gradient(145deg, #f43f5e, #e11d48)', text: '#ffffff' },
};

const CATEGORY_META: Record<
  BoardCategory,
  { labelId: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }
> = {
  all: { labelId: 'Semua Board', labelEn: 'All Boards', icon: Layers },
  iot: { labelId: 'IoT & Wi-Fi', labelEn: 'IoT & Wi-Fi', icon: Wifi },
  arduino: { labelId: 'Arduino AVR', labelEn: 'Arduino AVR', icon: Cpu },
  arm: { labelId: 'ARM & RP2040', labelEn: 'ARM & RP2040', icon: Zap },
  education: { labelId: 'Edukasi STEM', labelEn: 'STEM Edu', icon: GraduationCap },
};

export const BoardSelectorModal: React.FC<BoardSelectorModalProps> = ({
  isOpen,
  onClose,
  selectedBoard,
  onSelectBoard,
  mode = 'ide',
  themeMode,
  language = 'id',
  onOpenBoardManager,
}) => {
  const isDark = themeMode === 'dark';
  const isEnglish = language === 'en';

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<BoardCategory>('all');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [detail, setDetail] = useState<BoardCatalogItem | null>(null);
  const rackRef = useRef<HTMLDivElement>(null);
  const lastBoardId = useRef('');
  const reduceMotion = useReducedMotion();
  const layoutPrefix = React.useId();
  const returnToList = () => {
    setDetail(null);
    requestAnimationFrame(() => rackRef.current?.querySelector<HTMLButtonElement>(
      `[data-board="${lastBoardId.current}"]`
    )?.focus());
  };

  const availableBoards = useMemo(() => getBoardsForMode(mode), [mode]);

  const currentBoardMeta = useMemo(
    () => findBoardByValue(selectedBoard) || availableBoards[0],
    [selectedBoard, availableBoards]
  );

  // Reset search & focus smoothly when opened
  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setActiveCategory('all');
    setDetail(null);
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (detail) returnToList();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, detail]);

  const categoryCounts = useMemo(() => {
    const counts: Record<BoardCategory, number> = {
      all: availableBoards.length,
      iot: 0,
      arduino: 0,
      arm: 0,
      education: 0,
    };
    for (const b of availableBoards) {
      counts[b.category] += 1;
    }
    return counts;
  }, [availableBoards]);

  const filteredBoards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableBoards.filter((item) => {
      const matchesCat = activeCategory === 'all' || item.category === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.ideValue || '',
        item.simValue || '',
        item.vendor,
        item.chip,
        item.connectivity,
        item.pins,
        item.taglineId,
        item.taglineEn,
        ...item.languages,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [availableBoards, activeCategory, searchQuery]);

  const handleCardSelect = (item: BoardCatalogItem) => {
    const targetVal = getBoardValueForMode(item, mode);
    onSelectBoard(targetVal);
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="clay-board-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className={`clay-board-backdrop ${isDark ? 'clay-dark' : 'clay-light'}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clay-board-modal-title"
        >
          <motion.div
            key="clay-board-modal-window"
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
            onClick={(e) => e.stopPropagation()}
            className="clay-board-window"
          >
            {/* ── HEADER ──────────────────────────────────────────────────── */}
            <div
              className="flex items-start sm:items-center justify-between gap-4 px-5 sm:px-7 pt-5 sm:pt-6 pb-4 flex-shrink-0"
              style={{
                borderBottom: isDark
                  ? '1px solid rgba(255, 255, 255, 0.07)'
                  : '1px solid rgba(148, 163, 184, 0.22)',
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="clay-emblem">
                  <Cpu className="w-6 h-6" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2
                      id="clay-board-modal-title"
                      className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {isEnglish
                        ? mode === 'simulator'
                          ? 'Select Virtual Simulator Board'
                          : 'Select Microcontroller Board'
                        : mode === 'simulator'
                        ? 'Pilih Board Simulator Virtual'
                        : 'Pilih Board Mikrokontroler'}
                    </h2>
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border"
                      style={
                        mode === 'simulator'
                          ? {
                              background: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ecfdf5',
                              color: isDark ? '#6ee7b7' : '#047857',
                              borderColor: isDark ? 'rgba(52, 211, 153, 0.3)' : '#a7f3d0',
                            }
                          : {
                              background: isDark ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.18)' : 'var(--theme-pill-bg, #e0f2fe)',
                              color: isDark ? 'var(--accent-primary, #38bdf8)' : 'var(--theme-pill-text, #075985)',
                              borderColor: isDark ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.32)' : 'var(--theme-pill-border, #bae6fd)',
                            }
                      }
                    >
                      {mode === 'simulator' ? 'Simulator Rangkaian' : 'IDE & Upload'}
                    </span>
                  </div>
                  <p
                    className={`text-xs sm:text-[13px] mt-0.5 truncate ${
                      isDark ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {isEnglish
                      ? 'Choose the target microcontroller board for your project.'
                      : 'Pilih board mikrokontroler yang digunakan pada proyek Anda.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="clay-close-btn flex-shrink-0"
                aria-label={isEnglish ? 'Close board selector' : 'Tutup jendela pilih board'}
                title="Esc"
              >
                <X className="w-4.5 h-4.5" strokeWidth={2.4} />
              </button>
            </div>

            {/* ── SEARCH & CATEGORY FILTER BAR ───────────────────────────── */}
            {!detail && <div className="px-5 sm:px-7 pt-4 pb-2 flex flex-col md:flex-row md:items-center gap-3 flex-shrink-0">
              <div className="clay-search-box md:w-72 lg:w-80 flex-shrink-0">
                <Search
                  className={`w-4 h-4 ml-3.5 flex-shrink-0 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEnglish
                      ? 'Search ESP32, Arduino, Wi-Fi...'
                      : 'Cari ESP32, Arduino, Wi-Fi, STM32...'
                  }
                  className={`w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-[13px] font-semibold outline-none ${
                    isDark
                      ? 'text-slate-100 placeholder-slate-500'
                      : 'text-slate-800 placeholder-slate-400'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`mr-2.5 p-1 rounded-full cursor-pointer transition ${
                      isDark
                        ? 'text-slate-400 hover:text-white hover:bg-white/10'
                        : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                    }`}
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
                {(Object.keys(CATEGORY_META) as BoardCategory[]).map((cat) => {
                  if (cat !== 'all' && categoryCounts[cat] === 0) return null;
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.icon;
                  const active = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`clay-filter-pill ${active ? 'is-active' : ''}`}
                    >
                      <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{isEnglish ? meta.labelEn : meta.labelId}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          active
                            ? 'bg-white/25 text-white'
                            : isDark
                            ? 'bg-white/8 text-slate-300'
                            : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {categoryCounts[cat]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            }
            {/* ── SCROLLABLE CLAY CARD GRID ──────────────────────────────── */}
            <div className="clay-board-scroll flex-1 overflow-y-auto px-5 sm:px-7 py-4 sm:py-5">
              {detail ? <BoardDetail key={detail.id} board={detail} en={isEnglish} theme={themeMode}
                layoutId={layoutPrefix+detail.id} back={returnToList} select={() => handleCardSelect(detail)}/> : filteredBoards.length === 0 ? (
                <div
                  className={`flex flex-col items-center justify-center py-16 text-center rounded-3xl ${
                    isDark ? 'bg-white/[0.02] text-slate-400' : 'bg-white/50 text-slate-500'
                  }`}
                >
                  <Search className="w-10 h-10 mb-3 opacity-40" />
                  <p className="text-sm font-bold">
                    {isEnglish ? 'No matching boards found' : 'Board tidak ditemukan'}
                  </p>
                  <p className="text-xs opacity-75 mt-1">
                    {isEnglish
                      ? 'Try another keyword like Arduino, ESP32, or micro:bit.'
                      : 'Coba kata kunci lain seperti Arduino, ESP32, Pico, atau micro:bit.'}
                  </p>
                </div>
              ) : (
                <div ref={rackRef} className="clay-board-rack grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredBoards.map((item) => {
                    const valueForMode = getBoardValueForMode(item, mode);
                    const isSelected =
                      selectedBoard.trim().toLowerCase() === valueForMode.trim().toLowerCase() ||
                      currentBoardMeta?.id === item.id;
                    const badgeStyle = ACCENT_BADGE_STYLES[item.accent];
                    const catMeta = CATEGORY_META[item.category];

                    return (
                      <article
                        key={item.id}
                        className={`clay-board-card group ${isSelected ? 'is-selected' : ''}`}
                      >
                        {/* Real Hardware Photography Showcase */}
                        <div className="clay-photo-stage">
                          <motion.img layoutId={reduceMotion ? undefined : layoutPrefix+item.id}
                            src={item.image}
                            alt={item.name}
                            loading="eager"
                            decoding="async"
                            className={`clay-photo-img ${
                              item.imageFit === 'contain'
                                ? 'object-contain p-3'
                                : 'object-cover'
                            }`}
                          />

                          <span className="clay-photo-badge clay-explore-hint" aria-hidden="true">{isEnglish ? 'Explore' : 'Jelajahi'} ↗</span>
                          {/* Top-left family badge */}
                          <span
                            className="clay-photo-badge absolute top-2.5 left-2.5"
                            style={{ background: badgeStyle.bg, color: badgeStyle.text }}
                          >
                            {isEnglish ? catMeta.labelEn : catMeta.labelId}
                          </span>

                          {/* Top-right Active or Popular badge */}
                          {isSelected ? (
                            <span
                              className="clay-photo-badge absolute top-2.5 right-2.5"
                              style={{
                                background: 'linear-gradient(145deg, #10b981, #059669)',
                                color: '#ffffff',
                              }}
                            >
                              <Check className="w-3 h-3" strokeWidth={3} />
                              {isEnglish ? 'Active' : 'Aktif'}
                            </span>
                          ) : item.popular ? (
                            <span
                              className="clay-photo-badge absolute top-2.5 right-2.5"
                              style={{
                                background: 'rgba(255, 255, 255, 0.92)',
                                color: '#0f172a',
                              }}
                            >
                              <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                              {isEnglish ? 'Popular' : 'Populer'}
                            </span>
                          ) : null}
                        </div>

                        {/* Card Details */}
                        <div className="pt-3.5 px-1 flex-1 flex flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3
                                className={`text-[15px] font-extrabold leading-snug tracking-tight truncate ${
                                  isDark ? 'text-white' : 'text-slate-900'
                                }`}
                              >
                                {item.name}
                              </h3>
                              <p
                                className="text-[11px] font-semibold mt-0.5 truncate"
                                style={{ color: 'var(--accent-primary, #0284c7)' }}
                              >
                                {item.chip} · {item.vendor}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg flex-shrink-0 ${
                                isDark
                                  ? 'bg-white/8 text-slate-300'
                                  : 'bg-slate-200/75 text-slate-700'
                              }`}
                            >
                              {item.voltage}
                            </span>
                          </div>

                          <p
                            className={`text-[11.5px] leading-relaxed mt-2 line-clamp-2 ${
                              isDark ? 'text-slate-400' : 'text-slate-600'
                            }`}
                          >
                            {isEnglish ? item.taglineEn : item.taglineId}
                          </p>

                          {/* Spec Pills */}
                          <div className="flex flex-wrap gap-1.5 mt-3 mb-3.5">
                            <span className="clay-spec-pill">
                              <Gauge className="w-3 h-3 text-sky-500 flex-shrink-0" />
                              {item.clock}
                            </span>
                            <span className="clay-spec-pill">
                              <Wifi className="w-3 h-3 text-indigo-500 flex-shrink-0" />
                              {item.connectivity}
                            </span>
                            <span className="clay-spec-pill">
                              <Cpu className="w-3 h-3 text-teal-500 flex-shrink-0" />
                              {item.pins}
                            </span>
                          </div>

                          {/* Card Footer */}
                          <div
                            className="mt-auto pt-3 flex items-center justify-between gap-2"
                            style={{
                              borderTop: isDark
                                ? '1px solid rgba(255, 255, 255, 0.06)'
                                : '1px solid rgba(148, 163, 184, 0.18)',
                            }}
                          >
                            <div className="flex items-center gap-1 flex-wrap">
                              {item.languages.map((lang) => (
                                <span
                                  key={lang}
                                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md ${
                                    isDark
                                      ? 'bg-white/[0.06] text-slate-300'
                                      : 'bg-slate-200/65 text-slate-600'
                                  }`}
                                >
                                  {lang}
                                </span>
                              ))}
                            </div>

                            <button type="button" onClick={() => handleCardSelect(item)}
                              aria-label={(isEnglish ? "Use " : "Gunakan ") + item.name}
                              className={`clay-card-action flex-shrink-0 ${
                                isSelected ? 'is-selected' : 'is-idle'
                              }`}
                            >
                              {isSelected ? (
                                <>
                                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                  {isEnglish ? 'Selected' : 'Dipilih'}
                                </>
                              ) : isEnglish ? (
                                'Choose'
                              ) : (
                                'Pilih Board'
                              )}
                            </button>
                          </div>
                        </div>
                        <button type="button" aria-label={(isEnglish ? 'Explore ' : 'Jelajahi ') + item.name}
                          data-board={item.id} className="clay-card-explore"
                          onClick={() => { lastBoardId.current = item.id; setDetail(item); }}/>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── FOOTER STATUS BAR ──────────────────────────────────────── */}
            <div
              className="px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3 flex-shrink-0"
              style={{
                borderTop: isDark
                  ? '1px solid rgba(255, 255, 255, 0.07)'
                  : '1px solid rgba(148, 163, 184, 0.22)',
                background: isDark
                  ? 'rgba(10, 14, 24, 0.45)'
                  : 'rgba(255, 255, 255, 0.45)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                {currentBoardMeta && (
                  <div className="w-10 h-7 rounded-lg overflow-hidden bg-white border border-slate-200/80 shadow-xs flex-shrink-0 flex items-center justify-center">
                    <img
                      src={currentBoardMeta.image}
                      alt={currentBoardMeta.name}
                      className="w-full h-full object-contain p-0.5"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {isEnglish ? 'Currently Active Board' : 'Board Aktif Saat Ini'}
                  </div>
                  <div
                    className={`text-xs sm:text-[13px] font-extrabold truncate ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {selectedBoard}
                    {currentBoardMeta ? ` · ${currentBoardMeta.chip}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                {onOpenBoardManager && mode === 'ide' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBoardManager();
                    }}
                    className="clay-filter-pill"
                  >
                    <Settings2 className="w-3.5 h-3.5 text-purple-500" />
                    <span>{isEnglish ? 'Board Core Manager' : 'Kelola Core Board'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="clay-filter-pill is-active"
                >
                  {isEnglish ? 'Done' : 'Selesai'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

/* ============================================================================
   REUSABLE CLAY BOARD TRIGGER PILL BUTTON
   ============================================================================ */
interface BoardTriggerButtonProps {
  board: string;
  onClick: () => void;
  themeMode: 'light' | 'dark';
  label?: string;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
}

export const BoardTriggerButton: React.FC<BoardTriggerButtonProps> = ({
  board,
  onClick,
  themeMode,
  label,
  disabled = false,
  compact = false,
  title,
}) => {
  const isDark = themeMode === 'dark';
  const meta = useMemo(() => findBoardByValue(board), [board]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title || `Pilih Board: ${board}`}
      aria-label={`Pilih board (${board})`}
      className={`clay-board-trigger flex-shrink-0 ${isDark ? 'is-dark' : 'is-light'} ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2 sm:px-2.5 py-1 text-xs'
      }`}
    >
      {label && (
        <span className="text-[10px] font-bold uppercase tracking-wide text-purple-400 hidden 2xl:inline">
          {label}
        </span>
      )}
      {meta ? (
        <span className="w-5 h-4 rounded-[6px] overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center flex-shrink-0 shadow-2xs">
          <img
            src={meta.image}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-contain p-[1px]"
          />
        </span>
      ) : (
        <Cpu className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--accent-primary, #0284c7)' }} />
      )}
      <span
        className={`font-bold truncate ${
          compact
            ? 'max-w-[120px] sm:max-w-[145px]'
            : 'max-w-[82px] sm:max-w-[105px] md:max-w-[120px] lg:max-w-[138px] 2xl:max-w-[160px]'
        }`}
      >
        {board}
      </span>
      <ChevronDown
        className="w-3.5 h-3.5 flex-shrink-0 opacity-80"
        style={{ color: 'var(--accent-primary, #0284c7)' }}
      />
    </button>
  );
};

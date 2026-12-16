import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Play,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Code2,
  Blocks,
  Wrench,
  Sliders,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import type { LangCode } from '../../i18n';
import { t } from '../../i18n';
import { PythonLogo } from '../icons/PythonLogo';
import { MicroPythonLogo } from '../icons/MicroPythonLogo';
import { ArduinoLogo } from '../icons/ArduinoLogo';
import { ProjectWorkshop } from './ProjectWorkshop';
import { KidsAnalogyCard } from './KidsAnalogyCards';
import { LessonWiring } from './LessonWiring';
import { LessonMission } from './LessonMission';
import { BlocklyPreview } from './BlocklyPreview';
import { BlockFieldGuide } from './BlockFieldGuide';

export interface LearningLessonItem {
  title: string;
  desc: string;
  content: string;
  code: string;
  xml?: string;
}

interface LearningPortalProps {
  account:string;
  language: LangCode;
  themeMode: 'light' | 'dark';
  learningCategory: 'fundamental' | 'micropython' | 'hardware';
  setLearningCategory: (cat: 'fundamental' | 'micropython' | 'hardware') => void;
  showLearningProjects: boolean;
  setShowLearningProjects: (show: boolean) => void;
  activeLessonIndex: number;
  setActiveLessonIndex: (idx: number | ((prev: number) => number)) => void;
  currentLessons: LearningLessonItem[];
  currentLesson: LearningLessonItem;
  exampleBlocks: string;
  showTechDetails: boolean;
  setShowTechDetails: (show: boolean) => void;
  onLoadToEditor: () => void;
  visualizerNode: React.ReactNode;
}

const PROGRESS_STORAGE_KEY = 'robolab_learning_completed_v1';

function loadCompletedMap(storageKey:string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Cleans raw markdown/LaTeX tokens in legacy technical prose so it reads cleanly for everyone */
function formatProseInline(text: string): string {
  return text
    .replace(/\$\$R\s*=\s*\\frac\{V_\{CC\}\s*-\s*V_f\}\{I\}\s*=\s*\\frac\{5\.0\\text\{V\}\s*-\s*2\.0\\text\{V\}\}\{0\.015\\text\{A\}\}\s*=\s*200\\,\\Omega\$\$/g, 'R = (5,0V − 2,0V) ÷ 0,015A = 200 Ω')
    .replace(/\\,\\Omega/g, ' Ω')
    .replace(/\$V_f\$/g, 'Vf')
    .replace(/\$V\s*=\s*I\s*\\times\s*R\$/g, 'V = I × R')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`(.*?)`/g, '$1');
}

export const LearningPortal: React.FC<LearningPortalProps> = ({
  language,account,
  themeMode,
  learningCategory,
  setLearningCategory,
  showLearningProjects,
  setShowLearningProjects,
  activeLessonIndex,
  setActiveLessonIndex,
  currentLessons,
  currentLesson,
  exampleBlocks,
  showTechDetails,
  setShowTechDetails,
  onLoadToEditor,
  visualizerNode,
}) => {
  const isLight = themeMode === 'light';
  const [viewMode, setViewMode] = useState<'split' | 'blocks' | 'code'>('split');
  const [copied, setCopied] = useState(false);
  const storageKey=PROGRESS_STORAGE_KEY+':'+account;
  const [failed,setFailed]=useState(false);
  const [completed, setCompleted] = useState<Record<string, boolean>>(() => loadCompletedMap(storageKey));

  useEffect(() => {
    setCopied(false);
  }, [learningCategory, activeLessonIndex]);

  const lessonKey = `${learningCategory}:${activeLessonIndex}`;
  const isCurrentDone = !!completed[lessonKey];
  const trackCompletedCount = currentLessons.filter((_, idx) => completed[`${learningCategory}:${idx}`]).length;

  const markLessonCompleted = (key: string, value = true) => {
    const next={...completed,[key]:value};
    setCompleted(next);
    try{
      localStorage.setItem(storageKey,JSON.stringify(next));
      setFailed(false);
    }catch{setFailed(true)}
  };

  const handleCopyCode = () => {
    try {
      const req = (window as any).__electronRequire || (window as any).require;
      if (req) {
        const { clipboard } = req('electron');
        clipboard.writeText(currentLesson.code);
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(currentLesson.code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = currentLesson.code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const cleanTitle = currentLesson.title.replace(/^\d+\.\s*/, '');
  const boardBadge =
    learningCategory === 'hardware'
      ? 'Arduino Uno R3 · C++'
      : learningCategory === 'micropython'
      ? 'ESP32 DevKitC · MicroPython'
      : 'Python 3 · Dasar Pemrograman';

  const difficultyLabel =
    activeLessonIndex < 3 ? 'Pemula' : activeLessonIndex < 6 ? 'Menengah' : 'Lanjutan';

  const trackTabs: Array<{
    key: 'fundamental' | 'micropython' | 'hardware' | 'projects';
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: 'fundamental', label: 'Dasar Python', icon: <PythonLogo className="w-4 h-4" /> },
    { key: 'micropython', label: 'MicroPython IoT', icon: <MicroPythonLogo className="w-4 h-4" /> },
    { key: 'hardware', label: 'Arduino Uno', icon: <ArduinoLogo className="w-4 h-4" /> },
    { key: 'projects', label: 'Proyek Praktik', icon: <Wrench className="w-3.5 h-3.5" /> },
  ];

  const codeLines = (currentLesson.code || '').split('\n');

  return (
    <div
      className={`absolute inset-0 overflow-y-auto transition-colors ${
        isLight ? 'bg-[#f5f7fb] text-slate-900' : 'bg-[#090c12] text-slate-100'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
        {/* TOP EDITORIAL HEADER & TRACK NAVIGATION */}
        <header
          className={`learning-header rounded-2xl border px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 ${
            isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isLight
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-800 text-sky-400 border-slate-700'
              }`}
            >
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-base sm:text-lg font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {t(language, 'learning', 'title')}
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Panduan terstruktur pemrograman, rangkaian perangkat nyata, dan simulasi interaktif.
              </p>
            </div>
          </div>

          <nav
            aria-label="Jalur belajar"
            className={`grid grid-cols-2 sm:flex gap-1.5 rounded-xl p-1 border w-full sm:w-auto ${
              isLight ? 'bg-slate-100/90 border-slate-200/80' : 'bg-slate-950/70 border-slate-800'
            }`}
          >
            {trackTabs.map((tab) => {
              const active = showLearningProjects ? tab.key === 'projects' : tab.key === learningCategory;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setShowLearningProjects(tab.key === 'projects');
                    if (tab.key !== 'projects' && tab.key !== learningCategory) {
                      setLearningCategory(tab.key);
                      setActiveLessonIndex(0);
                    }
                  }}
                  className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-2 ${
                    active ? 'shadow-xs' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* BODY: EITHER PROJECT WORKSHOP OR 2-COLUMN CURRICULUM WORKSPACE */}
        {showLearningProjects ? (
          <ProjectWorkshop themeMode={themeMode} />
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* LEFT SIDEBAR: CALM CURRICULUM SYLLABUS */}
            <aside className="w-full lg:w-72 shrink-0 space-y-3">
              {/* Track Progress Summary */}
              <div
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-bold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    Daftar Materi
                  </span>
                  <span className={`font-mono text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {trackCompletedCount}/{currentLessons.length} {language==='en'?'completed':'selesai'} {failed&&<span role="alert">· Gagal disimpan</span>}
                  </span>
                </div>
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-100' : 'bg-slate-800'}`}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${currentLessons.length ? (trackCompletedCount / currentLessons.length) * 100 : 0}%`,
                      background: 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>

              {/* Mobile Lesson Selector */}
              <div className="lg:hidden">
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Pilih Materi:
                </label>
                <select
                  className={`block w-full px-3.5 py-2.5 rounded-xl border font-semibold text-xs outline-none cursor-pointer ${
                    isLight
                      ? 'bg-white text-slate-900 border-slate-300'
                      : 'bg-slate-900 text-slate-100 border-slate-700'
                  }`}
                  value={activeLessonIndex}
                  onChange={(e) => setActiveLessonIndex(Number(e.target.value))}
                >
                  {currentLessons.map((lesson, i) => (
                    <option key={lesson.title} value={i}>
                      {i + 1}. {lesson.title.replace(/^\d+\.\s*/, '')}
                    </option>
                  ))}
                </select>
              </div>

              {/* Desktop Lesson List */}
              <nav aria-label="Daftar pelajaran" className="hidden lg:flex flex-col gap-1.5 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
                {currentLessons.map((lesson, idx) => {
                  const isSelected = activeLessonIndex === idx;
                  const isDone = !!completed[`${learningCategory}:${idx}`];
                  return (
                    <button
                      key={lesson.title}
                      type="button"
                      onClick={() => setActiveLessonIndex(idx)}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? isLight
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-slate-800/90 text-white border-slate-600'
                          : isLight
                          ? 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                          : 'bg-[#0f131d] border-slate-800/80 text-slate-300 hover:bg-slate-900/70 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : isSelected
                            ? isLight
                              ? 'bg-white/20 text-white'
                              : 'bg-sky-500/20 text-sky-300'
                            : isLight
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-snug line-clamp-2">
                          {lesson.title.replace(/^\d+\.\s*/, '')}
                        </div>
                        <p
                          className={`text-[11px] mt-1 leading-snug line-clamp-2 ${
                            isSelected
                              ? 'text-slate-300'
                              : isLight
                              ? 'text-slate-500'
                              : 'text-slate-400'
                          }`}
                        >
                          {lesson.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </nav>
            </aside>

            {/* MAIN CONTENT WORKSPACE */}
            <main className="flex-1 min-w-0 w-full space-y-6">
              {/* LESSON TITLE HERO BAR */}
              <section
                className={`rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                }`}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md ${
                        isLight ? 'bg-sky-50 text-sky-700' : 'bg-sky-500/15 text-sky-300'
                      }`}
                    >
                      Materi {activeLessonIndex + 1} dari {currentLessons.length}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      <Cpu className="w-3 h-3 opacity-70" />
                      <span>{boardBadge}</span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md ${
                        isLight ? 'bg-emerald-50 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {difficultyLabel}
                    </span>
                  </div>

                  <h3 className={`text-lg sm:text-xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {cleanTitle}
                  </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onLoadToEditor}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-semibold transition cursor-pointer shadow-xs hover:opacity-95"
                    style={{ background: 'var(--accent-primary)' }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{t(language, 'learning', 'loadToEditor')}</span>
                  </button>
                </div>
              </section>

              {/* 1. PLAIN-LANGUAGE CONCEPT GUIDE */}
              <KidsAnalogyCard
                category={learningCategory}
                lessonIndex={activeLessonIndex}
                themeMode={themeMode}
              />

              {/* 2. REAL-DEVICE CIRCUIT DIAGRAM (Arduino & MicroPython) */}
              {learningCategory !== 'fundamental' && (
                <LessonWiring
                  category={learningCategory}
                  index={activeLessonIndex}
                  themeMode={themeMode}
                />
              )}

              {/* 3. INTERACTIVE LAB / PLAYGROUND */}
              {visualizerNode && (
                <section
                  className={`lesson-visualizer-modern rounded-2xl border p-5 sm:p-6 ${
                    isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-500/15">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-sky-500" />
                      <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        Simulasi Interaktif
                      </h4>
                    </div>
                    <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Coba ubah kontrol di bawah untuk melihat hasilnya langsung
                    </span>
                  </div>
                  <div className="lesson-visualizer">{visualizerNode}</div>
                </section>
              )}

              {/* 4. LIVE BLOCKLY PREVIEW & CODE WORKBENCH */}
              <section
                className={`rounded-2xl border overflow-hidden ${
                  isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                }`}
              >
                <div
                  className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
                    isLight ? 'border-slate-100 bg-slate-50/70' : 'border-slate-800/80 bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Blocks className="w-4 h-4 text-sky-500" />
                    <div>
                      <h4 className={`text-xs sm:text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        Pratinjau Blok Visual &amp; Kode Program
                      </h4>
                      <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        Susunan blok sesuai editor Blockly di RoboLab Studio — geser atau perbesar untuk melihat detail.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {exampleBlocks && (
                      <div
                        className={`inline-flex p-0.5 rounded-lg border ${
                          isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        {(
                          [
                            { key: 'split', label: 'Berdampingan' },
                            { key: 'blocks', label: 'Blok Visual' },
                            { key: 'code', label: 'Kode' },
                          ] as const
                        ).map((mode) => {
                          const active = viewMode === mode.key;
                          return (
                            <button
                              key={mode.key}
                              type="button"
                              onClick={() => setViewMode(mode.key)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                active
                                  ? isLight
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'bg-slate-800 text-white'
                                  : isLight
                                  ? 'text-slate-600 hover:text-slate-900'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        copied
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : isLight
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? t(language, 'learning', 'copied') : t(language, 'learning', 'copy')}</span>
                    </button>
                  </div>
                </div>

                <div
                  className={`p-4 grid gap-4 ${
                    exampleBlocks && viewMode === 'split'
                      ? 'grid-cols-1 xl:grid-cols-2 items-start'
                      : 'grid-cols-1'
                  }`}
                >
                  {/* Live Blockly Workspace Preview */}
                  {exampleBlocks && (viewMode === 'split' || viewMode === 'blocks') && (
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                          <Blocks className="w-3.5 h-3.5 text-sky-500" />
                          <span>Susunan Blok Blockly</span>
                        </span>
                        <span className={isLight ? 'text-slate-400' : 'text-slate-500'}>
                          Seret kanvas untuk menggeser
                        </span>
                      </div>
                      <BlocklyPreview
                        key={`${learningCategory}-${activeLessonIndex}-${themeMode}`}
                        xml={exampleBlocks}
                        themeMode={themeMode}
                      />
                    </div>
                  )}

                  {/* Code Listing */}
                  {(!exampleBlocks || viewMode === 'split' || viewMode === 'code') && (
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                          <Code2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{t(language, 'learning', 'codeExample')}</span>
                        </span>
                        <span className={`font-mono ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                          {learningCategory === 'hardware' ? 'main.ino' : 'main.py'}
                        </span>
                      </div>
                      <div className={`rounded-xl border p-4 overflow-auto max-h-[460px] ${isLight ? 'bg-[#0f172a] border-slate-800' : 'bg-[#070a10] border-slate-800'}`}>
                        <pre className="font-mono text-xs sm:text-[13px] leading-relaxed text-slate-100 select-text">
                          {codeLines.map((line, i) => (
                            <div key={i} className="flex gap-4 hover:bg-white/[0.03] px-1 rounded">
                              <span className="w-6 text-right select-none text-slate-600 shrink-0">{i + 1}</span>
                              <span
                                className={
                                  line.trim().startsWith('//') || line.trim().startsWith('#')
                                    ? 'text-slate-400'
                                    : 'text-emerald-300'
                                }
                              >
                                {line || ' '}
                              </span>
                            </div>
                          ))}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 5. INTERACTIVE 3-STEP PRACTICE CHECKLIST */}
              <LessonMission
                category={learningCategory}
                index={activeLessonIndex}
                themeMode={themeMode}
              />

              {/* 6. OPTIONAL REFERENCE TOOLS (Block Dictionary + Technical Deep-Dive) */}
              <div className="space-y-3">
                {learningCategory === 'hardware' && <BlockFieldGuide themeMode={themeMode} />}

                <div
                  className={`rounded-2xl border overflow-hidden ${
                    isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setShowTechDetails(!showTechDetails)}
                    className={`w-full flex items-center justify-between px-5 py-3.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                      isLight ? 'hover:bg-slate-50 text-slate-800' : 'hover:bg-slate-900/60 text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-sky-500" />
                      <span>Pendalaman Materi Teknis (Opsional)</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 opacity-60 transition-transform duration-200 ${
                        showTechDetails ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showTechDetails && (
                    <div
                      className={`px-5 pb-5 pt-3 border-t text-xs sm:text-[13px] leading-relaxed space-y-3 ${
                        isLight
                          ? 'border-slate-100 text-slate-600'
                          : 'border-slate-800/80 text-slate-300'
                      }`}
                    >
                      {currentLesson.content.split('\n\n').map((paragraph, pIdx) => {
                        if (paragraph.startsWith('###')) {
                          return (
                            <h5
                              key={pIdx}
                              className={`text-sm font-bold pt-2 ${
                                isLight ? 'text-slate-900' : 'text-white'
                              }`}
                            >
                              {formatProseInline(paragraph.replace(/^#+\s*/, '').trim())}
                            </h5>
                          );
                        }
                        if (paragraph.trim().startsWith('-')) {
                          return (
                            <ul key={pIdx} className="list-disc pl-5 space-y-1.5">
                              {paragraph.split('\n').map((li, liIdx) => (
                                <li key={liIdx}>
                                  {formatProseInline(li.replace(/^\s*-\s*/, '').trim())}
                                </li>
                              ))}
                            </ul>
                          );
                        }
                        return <p key={pIdx}>{formatProseInline(paragraph)}</p>;
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 7. CLEAN FOOTER NAVIGATION */}
              <footer
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
                }`}
              >
                <button
                  type="button"
                  disabled={activeLessonIndex <= 0}
                  onClick={() => setActiveLessonIndex((i) => Math.max(0, i - 1))}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                    isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Materi Sebelumnya</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => markLessonCompleted(lessonKey, !isCurrentDone)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isCurrentDone
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isCurrentDone ? 'Sudah Dipahami' : 'Tandai Selesai'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={activeLessonIndex >= currentLessons.length - 1}
                    onClick={() => {
                      markLessonCompleted(lessonKey, true);
                      setActiveLessonIndex((i) => Math.min(currentLessons.length - 1, i + 1));
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40 shadow-xs"
                    style={{ background: 'var(--accent-primary)' }}
                  >
                    <span>Lanjut Materi Berikutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </footer>
            </main>
          </div>
        )}
      </div>
    </div>
  );
};


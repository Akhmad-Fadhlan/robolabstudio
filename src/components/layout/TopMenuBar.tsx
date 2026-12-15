import { isPythonSourceFile } from '../../utils/sourceFileTypes';
import { RoboLabMark } from '../icons/RoboLabLogo';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  FolderOpen, Save, Check, Upload, Package, 
  MoreHorizontal, Cpu, Settings, 
  HelpCircle, Info, MessageSquare, Code, 
  Search, Sliders, RefreshCw, LogOut, Globe, UserRound, ChevronDown, Maximize, Minimize
} from 'lucide-react';
import type { LangCode } from '../../i18n';
import { LANGUAGES, t } from '../../i18n';
import { PythonLogo } from '../icons/PythonLogo';
import { BoardSelectorModal, BoardTriggerButton } from '../BoardSelectorModal';

interface TopMenuBarProps {
  isSerialConnected: boolean;
  connectedPort: string;
  board: string;
  setBoard: (board: string) => void;
  port: string;
  setPort: (port: string) => void;
  availablePorts: Array<{ address: string }>;
  onRefreshPorts?: () => void;
  
  // Handlers
  handleNativeOpenFile: () => void;
  handleSaveFile: () => void;
  handleArduinoHardwareAction: (action: 'verify' | 'upload' | 'flash-firmware') => void;
  handleInstallCores: () => void;
  handleRunPython: () => void;
  
  // File state
  files: { [filename: string]: string };
  activeFile: string;
  savedFiles: { [filename: string]: string };
  
  // UI View Modes
  uiMode: 'student' | 'pro';
  setUiMode: (mode: 'student' | 'pro') => void;
  studentSubMode: 'block' | 'code';
  setStudentSubMode: (subMode: 'block' | 'code') => void;

  // Modals
  setShowSettingsModal: (show: boolean) => void;
  setShowHelpModal: (show: boolean) => void;
  setShowAboutModal?: (show: boolean) => void;
  setShowFeedbackModal?: (show: boolean) => void;
  onOpenBoardManager?: () => void;
  onOpenLibraryManager?: () => void;
  onOpenExtensions?: () => void;
  onOpenCommandPalette?: () => void;

  themeMode: 'light' | 'dark';

  // Auth
  userEmail?: string;
  userName?: string;
  userAvatar?: string;
  onSignOut?: () => void;

  // Language
  language: LangCode;
  onLanguageChange: (lang: LangCode) => void;
  onRequestWebPort?: () => void;
  isLocalBridgeOnline?: boolean;
  onOpenCompilerBridge?: () => void;
  currentTab?: string;
  simulation?: string;
}

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  isSerialConnected,
  connectedPort,
  board,
  setBoard,
  port,
  setPort,
  availablePorts,
  onRefreshPorts,
  handleNativeOpenFile,
  handleSaveFile,
  handleArduinoHardwareAction,
  handleInstallCores,
  handleRunPython,
  files,
  activeFile,
  savedFiles,
  uiMode,
  setUiMode,
  studentSubMode,
  setStudentSubMode,
  setShowSettingsModal,
  setShowHelpModal,
  setShowAboutModal,
  setShowFeedbackModal,
  onOpenBoardManager,
  onOpenLibraryManager,
  onOpenExtensions: _onOpenExtensions,
  onOpenCommandPalette,
  themeMode,
  userEmail,
  userName,
  userAvatar: _userAvatar,
  onSignOut,
  language,
  onLanguageChange,
  onRequestWebPort,
  isLocalBridgeOnline = false,
  onOpenCompilerBridge,
  currentTab = 'ide', simulation,
}) => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showBoardSelector, setShowBoardSelector] = useState(false);
  const [moreMenuPos, setMoreMenuPos] = useState<{ top: number; left: number }>({ top: 48, left: 220 });
  const [langMenuPos, setLangMenuPos] = useState<{ top: number; right: number }>({ top: 48, right: 16 });
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreDropdownRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(target) &&
        (!moreDropdownRef.current || !moreDropdownRef.current.contains(target))
      ) {
        setShowMoreMenu(false);
      }
      if (
        langMenuRef.current &&
        !langMenuRef.current.contains(target) &&
        (!langDropdownRef.current || !langDropdownRef.current.contains(target))
      ) {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [toolsOpen, setToolsOpen] = useState(false);
  const isMicrobit = board === 'BBC micro:bit';
  const isDark = themeMode === 'dark';
  const isFileModified = files[activeFile] !== savedFiles[activeFile];
  const isIdeTab = currentTab === 'ide';

  const id = language === 'id';
  const [account,setAccount] = useState(false);
  const [focus,setFocus] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const title = ({home:id?'Beranda':'Home', packages:'Library', learning:id?'Belajar':'Learn',
    simulator:simulation || 'Simulator', ide:activeFile || 'Editor'} as Record<string,string>)[currentTab];
  useEffect(()=>{setFocus(false);setAccount(false);setToolsOpen(false)},[currentTab]);
  useEffect(()=>{
    function outside(e:PointerEvent){
      if(!accountRef.current?.contains(e.target as Node)) setAccount(false);
      if(toolsOpen && !showBoardSelector && e.target instanceof Element &&
         !e.target.closest('#studio-tools,.studio-disclosure,.rl-shade')) setToolsOpen(false);
    }
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape') return;
      if(account) accountRef.current?.querySelector('button')?.focus();
      else if(toolsOpen && !showBoardSelector) {
        setToolsOpen(false);
        document.querySelector<HTMLButtonElement>('.studio-disclosure')?.focus();
      }
      else if(!showLangMenu && !showMoreMenu && !showBoardSelector) setFocus(false);
      setAccount(false);setShowLangMenu(false);setShowMoreMenu(false);
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
  },[toolsOpen,account,showLangMenu,showMoreMenu,showBoardSelector]);
  const focusLabel = focus ? (id?'Keluar mode fokus':'Exit focus mode') : (id?'Mode fokus':'Focus mode');

  // Helper: get translation for topBar section
  const tb = (key: string) => t(language, 'topBar', key);

  const currentLang = LANGUAGES.find(l => l.code === language) || LANGUAGES[1];

  return (
    <div data-focus={focus} data-dark={isDark} className="studio-topbar lab-surface relative z-[200] flex shrink-0 select-none flex-col border-b shadow-sm">
      {/* 1. TOP HEADER & MAIN TOOLBAR */}
      <div className="studio-strip px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-2 border-b border-white/5 overflow-x-auto overflow-y-hidden no-scrollbar flex-shrink-0 flex-nowrap">
        
        {/* Left: Branding + Main Action Buttons */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-shrink-0">
          {/* Logo & Title */}
          <div className="flex items-center gap-2 mr-0.5 flex-shrink-0">
            <RoboLabMark badge theme={isDark ? 'dark' : 'light'} className="h-8 w-8 shrink-0 sm:h-9 sm:w-9 drop-shadow-xs" />
            <div className="leading-none">
              <h1
                className="text-xs sm:text-sm font-extrabold tracking-tight whitespace-nowrap flex items-baseline gap-1"
                style={{ fontFamily: 'Outfit, Inter, sans-serif' }}
              >
                <span className={isDark ? 'text-slate-100' : 'text-[#0B2E70]'}>RoboLab</span>
                <span className={isDark ? 'text-amber-400 font-semibold' : 'text-[#D98B0A] font-semibold'}>Studio</span>
              </h1>
              <div className="rl-title" title={title}>{title}{isIdeTab && isFileModified && ' •'}</div>
            </div>
          </div>

          {/* Primary Action Buttons */}
          {isIdeTab && <div className="rl-actions flex items-center gap-0.5 sm:gap-1 flex-shrink-0">
            <button
              aria-label={tb("open")} onClick={handleNativeOpenFile}
              className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex-shrink-0 shadow-sm ${
                isDark ? 'hover:bg-white/10 text-slate-200' : 'bg-amber-100/70 hover:bg-amber-200/80 text-amber-900 border border-amber-200/90'
              }`}
              title={tb("open")+" (Ctrl+O)"}
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span >{tb('open')}</span>
            </button>

            <button
              aria-label={tb("save")} onClick={handleSaveFile}
              className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer relative flex-shrink-0 shadow-sm ${
                isDark ? 'hover:bg-white/10 text-slate-200' : 'bg-sky-100/70 hover:bg-sky-200/80 text-sky-900 border border-sky-200/90'
              }`}
              title={tb("save")+" (Ctrl+S)"}
            >
              <Save className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
              <span >{tb('save')}</span>
              {isFileModified && (
                <span className="w-1.5 h-1.5 bg-amber-400 rounded-full absolute top-1 right-1" title="File belum disimpan" />
              )}
            </button>

            {isIdeTab && (
              <>
                <div className="w-px h-4 bg-white/10 mx-0.5 sm:mx-1 flex-shrink-0" />

                {/* Primary Action Buttons: Context-aware (Python vs Arduino/C++) */}
                {isMicrobit ? (
                  <button type="button" onClick={() => handleArduinoHardwareAction('upload')}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-800 px-3 py-1 text-xs font-bold text-white"
                    data-upload title="Upload MicroPython ke BBC micro:bit">
                    <Upload className="h-4 w-4" /> Upload
                  </button>
                ) : isPythonSourceFile(activeFile) ? (
                  <button
                    data-upload onClick={handleRunPython}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer flex-shrink-0 shadow-md ${
                      isDark ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-amber-400 hover:bg-amber-500 text-amber-950 font-bold shadow-amber-400/30 border border-amber-400'
                    }`}
                    title="Jalankan Kode Python"
                  >
                    <PythonLogo className="w-3.5 h-3.5" />
                    <span className="font-bold hidden sm:inline">{tb('runPython')}</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => handleArduinoHardwareAction('verify')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex-shrink-0 shadow-sm ${
                        isDark ? 'hover:bg-white/10 text-emerald-300' : 'bg-emerald-100/70 hover:bg-emerald-200/80 text-emerald-900 border border-emerald-200/90'
                      }`}
                      aria-label={id?'Verifikasi':'Verify'} title="Verify / Compile Firmware"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                      <span className="hidden xl:inline">{tb('verify')}</span>
                    </button>

                    <button
                      onClick={() => handleArduinoHardwareAction('upload')}
                      className="flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer flex-shrink-0 shadow-md text-white hover:opacity-95"
                      style={{
                        background: 'var(--accent-gradient, linear-gradient(135deg, #0ea5e9, #0284c7))',
                        boxShadow: '0 4px 12px rgba(var(--accent-rgb, 14, 165, 233), 0.35)',
                      }}
                      data-upload title={id?"Unggah ke perangkat":"Upload to hardware"}
                    >
                      <Upload className="w-3.5 h-3.5 flex-shrink-0 !text-white text-white-force" />
                      <span className="hidden xl:inline font-bold !text-white text-white-force">{tb('upload')}</span>
                    </button>

                    {!isLocalBridgeOnline ? (
                      <button
                        type="button"
                        data-bridge onClick={onOpenCompilerBridge}
                        className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer flex-shrink-0 border ${
                          isDark
                            ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                        title="Pasang RoboLab Compiler Bridge untuk kompilasi dan upload lokal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        <span className="hidden 2xl:inline">Compiler Bridge</span>
                        <span className="hidden sm:inline 2xl:hidden">Compiler</span>
                        <span className="sm:hidden">Bridge</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-bridge onClick={onOpenCompilerBridge}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition cursor-pointer flex-shrink-0"
                        title="RoboLab Compiler Bridge aktif di komputer lokal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="hidden sm:inline">Bridge Aktif</span>
                      </button>
                    )}
                  </>
                )}
              </>
            )}

            {/* Dropdown "More" (3-dots button only, no text label to guarantee zero overlap) */}
            <div className="relative flex-shrink-0" ref={moreMenuRef}>
              <button
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setMoreMenuPos({
                    top: rect.bottom + 6,
                    left: Math.max(8, Math.min(rect.left, window.innerWidth - 220)),
                  });
                  setShowMoreMenu(!showMoreMenu);
                }}
                className={`flex items-center justify-center p-1.5 px-2.5 rounded-full text-xs font-bold transition cursor-pointer shadow-sm ${
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'bg-sky-100/70 hover:bg-sky-200/80 text-sky-900 border border-sky-200/90'
                }`}
                title="Menu Lainnya (Board Manager, Library, Python, Cores, dll.)"
              >
                <MoreHorizontal className="w-4 h-4 flex-shrink-0" />
              </button>

              {showMoreMenu && typeof document !== 'undefined' && createPortal(
                <div
                  ref={moreDropdownRef}
                  style={{
                    position: 'fixed',
                    maxHeight: `calc(100dvh - ${moreMenuPos.top + 10}px)`, overflowY:"auto", top: moreMenuPos.top,
                    left: moreMenuPos.left,
                    zIndex: 999999,
                  }}
                  className={`w-52 rounded-xl shadow-2xl border py-1.5 text-xs select-none ${
                    isDark ? 'bg-[#0f1118] border-white/15 text-slate-200 shadow-black/90' : 'bg-white border-slate-200 text-slate-800 shadow-slate-400/80'
                  }`}
                >
                  <div className={`border-b pb-1 mb-1 ${isDark ? 'border-white/10' : 'border-slate-100'}`}>
                    <button
                      onClick={() => { setShowMoreMenu(false); if (isMicrobit) handleArduinoHardwareAction('upload'); else handleRunPython(); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                    >
                      {isMicrobit ? <><Upload className="w-3.5 h-3.5" /> Upload</> : <><PythonLogo className="w-3.5 h-3.5" /> {tb('runPython')}</>}
                    </button>
                    <button
                      onClick={() => { setShowMoreMenu(false); handleInstallCores(); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                    >
                      <Package className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} /> {tb('installCore')}
                    </button>
                  </div>
                  <button
                    onClick={() => { setShowMoreMenu(false); onOpenBoardManager?.(); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} /> {tb('boardManager')}
                  </button>

                  <button
                    onClick={() => { setShowMoreMenu(false); onOpenLibraryManager?.(); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <Sliders className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} /> {tb('libraryManager')}
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-white/10' : 'bg-slate-100'}`} />

                  <button
                    onClick={() => { setShowMoreMenu(false); setShowSettingsModal(true); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" /> {tb('settings')}
                  </button>

                  <button
                    onClick={() => { setShowMoreMenu(false); setShowHelpModal(true); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} /> {tb('documentation')}
                  </button>

                  <button
                    onClick={() => { setShowMoreMenu(false); setShowAboutModal?.(true); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <Info className="w-3.5 h-3.5 text-amber-400" /> {tb('about')}
                  </button>

                  <button
                    onClick={() => { setShowMoreMenu(false); setShowFeedbackModal?.(true); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left transition cursor-pointer ${isDark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-950'}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-rose-400" /> {tb('feedback')}
                  </button>
                </div>,
                document.body
              )}
            </div>
          </div>}
        </div>

        {isIdeTab && <button className="studio-disclosure" aria-label={[(id?'Alat proyek':'Project tools'),board,isSerialConnected && port===connectedPort && port!=='none'?tb('connected'):tb('disconnected')].join(', ')} title={(id?'Alat proyek · ':'Project tools · ')+board} aria-expanded={toolsOpen} aria-controls="studio-tools" onClick={() => setToolsOpen(!toolsOpen)}><Sliders size={16}/><span className="rl-board-name">{board || (id?'Alat proyek':'Project tools')}</span>
          <i className="rl-port-dot" data-online={isSerialConnected && port===connectedPort && port!=='none'} title={isSerialConnected && port===connectedPort && port!=='none'?tb('connected'):tb('disconnected')}/>
          <ChevronDown size={14}/></button>}
        {isIdeTab && toolsOpen && <button className="rl-shade" aria-label={id?'Tutup panel':'Close panel'} onClick={()=>setToolsOpen(false)}/>}
        {/* Right: Mode Switchers, Selectors & Command Palette Trigger */}
        {isIdeTab && <div id="studio-tools" data-open={toolsOpen} className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0 min-w-0">
          {isIdeTab && (
            <>
              <div className="rl-sheet-heading">
                <strong>{id?'Alat proyek':'Project tools'}</strong>
                <button onClick={()=>setToolsOpen(false)}>{id?'Selesai':'Done'}</button>
              </div>
              {/* Mode Switcher: Student Mode vs Professional Mode */}
              <div
                className={`flex items-center p-0.5 rounded-xl border flex-shrink-0 ${
                  isDark ? 'bg-black/40 border-white/10' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  onClick={() => setUiMode('student')}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    uiMode === 'student'
                      ? '!text-white text-white-force shadow-sm'
                      : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                  }`}
                  style={uiMode === 'student' ? { background: 'var(--accent-gradient)' } : undefined}
                  title="Mode Siswa: Tampilan fokus untuk pemula"
                >
                  <span>{tb('student')}</span>
                </button>
                <button
                  onClick={() => setUiMode('pro')}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    uiMode === 'pro'
                      ? '!text-white text-white-force shadow-sm'
                      : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                  }`}
                  style={uiMode === 'pro' ? { background: 'var(--accent-gradient)' } : undefined}
                  title="Mode Pro: Tampilan lengkap dengan Explorer & Multi-editor"
                >
                  <span>{tb('pro')}</span>
                </button>
              </div>

              {/* If in Student Mode, show Sub-toggle: Block vs Code */}
              {uiMode === 'student' && (
                <div
                  className={`flex items-center p-0.5 rounded-xl border flex-shrink-0 ${
                    isDark ? 'bg-black/40 border-white/10' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <button
                    onClick={() => setStudentSubMode('block')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      studentSubMode === 'block'
                        ? '!text-white text-white-force shadow-sm'
                        : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                    }`}
                    style={studentSubMode === 'block' ? { background: 'var(--accent-primary)' } : undefined}
                    title="Tampilan Visual Block"
                  >
                    <Sliders className="w-3 h-3 flex-shrink-0" />
                    <span className="hidden md:inline">{tb('block')}</span>
                  </button>
                  <button
                    onClick={() => setStudentSubMode('code')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      studentSubMode === 'code'
                        ? '!text-white text-white-force shadow-sm'
                        : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                    }`}
                    style={studentSubMode === 'code' ? { background: 'var(--accent-primary)' } : undefined}
                    title="Tampilan Kode Program"
                  >
                    <Code className="w-3 h-3 flex-shrink-0" />
                    <span className="hidden md:inline">{tb('code')}</span>
                  </button>
                </div>
              )}

              {/* Board Selector — Claymorphism Modal Trigger */}
              <BoardTriggerButton
                board={board}
                onClick={() => setShowBoardSelector(true)}
                themeMode={themeMode}
                label={tb('boardLabel')}
                title={`${tb('boardLabel')} ${board} — Klik untuk memilih board`}
              />

              <BoardSelectorModal
                isOpen={showBoardSelector}
                onClose={() => setShowBoardSelector(false)}
                selectedBoard={board}
                onSelectBoard={setBoard}
                mode="ide"
                themeMode={themeMode}
                language={language}
                onOpenBoardManager={onOpenBoardManager}
              />

              {/* Port Selector */}
              <div className={`flex items-center gap-1.5 rounded-full px-2 sm:px-2.5 py-1 border flex-shrink-0 shadow-sm ${
                isDark ? 'bg-white/5 border-white/10' : 'bg-[var(--theme-pill-bg,#e0f2fe)] hover:opacity-90 border-[var(--theme-pill-border,#bae6fd)] text-[var(--theme-pill-text,#075985)]'
              }`}>
                <span className="text-[10px] font-bold uppercase tracking-wide hidden 2xl:inline" style={{ color: 'var(--accent-primary)' }}>{tb('portLabel')}</span>
                <select 
                  value={port} 
                  onChange={(e) => {
                    if (e.target.value === '__request_web_serial__') {
                      onRequestWebPort?.();
                    } else {
                      setPort(e.target.value);
                    }
                  }}
                  className="bg-transparent text-xs font-semibold outline-none cursor-pointer max-w-[65px] sm:max-w-[80px] md:max-w-[95px] lg:max-w-[110px] 2xl:max-w-[145px] truncate"
                >
                  {availablePorts.map((p) => (
                    <option key={p.address} value={p.address} className={isDark ? 'bg-[#0e0f16]' : 'bg-white'}>
                      {p.address}
                    </option>
                  ))}
                  {onRequestWebPort && (
                    <option value="__request_web_serial__" className={isDark ? 'bg-[#0e0f16] text-sky-400 font-bold' : 'bg-white text-sky-700 font-bold'}>
                      + Pilih USB (Web Serial)...
                    </option>
                  )}
                  <option value="none" className={isDark ? 'bg-[#0e0f16]' : 'bg-white'}>{id?'Pilih port':'Select port'}</option>
                </select>
                {onRefreshPorts && (
                  <button
                    onClick={() => {
                      if (onRequestWebPort) {
                        onRequestWebPort();
                      } else {
                        onRefreshPorts();
                      }
                    }}
                    title={onRequestWebPort ? 'Pilih / Hubungkan Port USB (CH340 / CP2102)' : 'Refresh Port USB'}
                    className={`p-0.5 rounded transition-colors cursor-pointer ${
                      isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                    style={{ lineHeight: 0 }}
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Connected Indicator */}
              {isSerialConnected && connectedPort === port && port !== 'none' ? (
                <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 border flex-shrink-0 shadow-sm font-extrabold ${
                  isDark ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-emerald-100 border-emerald-200 text-emerald-700'
                }`} title={`Connected to ${connectedPort}`}>
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse flex-shrink-0" />
                  <span className="text-[11px] tracking-wide">{tb('connected')}</span>
                </div>
              ) : (
                <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 border flex-shrink-0 shadow-sm font-extrabold ${
                  isDark ? 'bg-rose-500/15 border-rose-500/30 text-rose-400' : 'bg-rose-100 border-rose-200 text-rose-700'
                }`} title="Disconnected">
                  <span className="w-2 h-2 bg-rose-500 rounded-full flex-shrink-0" />
                  <span className="text-[11px] tracking-wide">{tb('disconnected')}</span>
                </div>
              )}
            </>
          )}

          {onOpenCompilerBridge && <button className="rl-sheet-bridge" onClick={()=>{setToolsOpen(false);onOpenCompilerBridge()}}>
            <Cpu size={17}/> Compiler Bridge {isLocalBridgeOnline && (id?'· Aktif':'· Online')}
          </button>}
        </div>}
        <div className="rl-global">
          {(isIdeTab || currentTab==='simulator') &&
            <button title={focusLabel} aria-label={focusLabel} aria-pressed={focus} onClick={()=>setFocus(!focus)}>
              {focus?<Minimize size={18}/>:<Maximize size={18}/>}
            </button>}
          {/* Command Palette / Search Button */}
          <button
            onClick={onOpenCommandPalette}
            className={`px-2.5 py-1 rounded-full border transition cursor-pointer flex-shrink-0 flex items-center gap-1.5 shadow-sm ${
              isDark ? 'hover:opacity-90' : 'bg-[var(--theme-pill-bg,#e0f2fe)] border-[var(--theme-pill-border,#bae6fd)] text-[var(--theme-pill-text,#075985)] hover:opacity-90'
            }`}
            style={
              isDark
                ? {
                    background: 'rgba(var(--accent-rgb, 56, 189, 248), 0.14)',
                    borderColor: 'rgba(var(--accent-rgb, 56, 189, 248), 0.3)',
                    color: 'var(--accent-primary, #38bdf8)',
                  }
                : undefined
            }
            aria-label={tb("search")} title={tb("search")+" (Ctrl + K)"}
          >
            <Search className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-xs font-bold hidden xl:inline">{tb('search')}</span>
          </button>

          {/* ── Language Switcher ── */}
          <div className="relative flex-shrink-0" ref={langMenuRef}>
            <button
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setLangMenuPos({
                  top: rect.bottom + 6,
                  right: Math.max(8, window.innerWidth - rect.right),
                });
                setShowLangMenu(!showLangMenu);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition cursor-pointer flex-shrink-0 shadow-sm ${
                isDark
                  ? 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  : 'bg-[var(--theme-pill-bg,#e0f2fe)] border-[var(--theme-pill-border,#bae6fd)] text-[var(--theme-pill-text,#075985)] hover:opacity-90 font-bold'
              }`}
              aria-expanded={showLangMenu} title={tb('changeLanguage')}
            >
              <Globe className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="text-xs font-bold hidden sm:inline">{currentLang.flag}</span>
            </button>

            {showLangMenu && typeof document !== 'undefined' && createPortal(
              <div
                ref={langDropdownRef}
                style={{
                  position: 'fixed',
                  top: langMenuPos.top,
                  right: langMenuPos.right,
                  zIndex: 999999,
                }}
                className={`w-52 rounded-xl shadow-2xl border py-1.5 text-xs select-none ${
                  isDark ? 'bg-[#0f1118] border-white/15 text-slate-200 shadow-black/90' : 'bg-white border-slate-200 text-slate-800 shadow-slate-400/80'
                }`}
              >
                {/* Dropdown header */}
                <div className={`px-3 pb-1.5 mb-1 border-b text-[10px] font-bold uppercase tracking-widest ${
                  isDark ? 'text-slate-500 border-white/5' : 'text-slate-400 border-slate-100'
                }`}>
                  {tb('changeLanguage')}
                </div>

                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => { onLanguageChange(lang.code); setShowLangMenu(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition cursor-pointer ${
                      language === lang.code
                        ? 'font-bold'
                        : isDark
                          ? 'hover:bg-white/5 text-slate-300'
                          : 'hover:bg-slate-50 text-slate-700'
                    }`}
                    style={
                      language === lang.code
                        ? {
                            background: 'rgba(var(--accent-rgb, 14, 165, 233), 0.14)',
                            color: 'var(--accent-primary, #0284c7)',
                          }
                        : undefined
                    }
                  >
                    <span className="text-base leading-none">{lang.flag}</span>
                    <div className="flex flex-col">
                      <span className="font-semibold text-[11px] leading-tight">{lang.label}</span>
                      <span className={`text-[9px] uppercase tracking-wide ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{lang.code.toUpperCase()}</span>
                    </div>
                    {language === lang.code && (
                      <Check className="ml-auto w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                    )}
                  </button>
                ))}
              </div>,
              document.body
            )}
          </div>

          {(userEmail || onSignOut) && <div ref={accountRef} className="rl-account"
            onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))setAccount(false)}}>
            <button aria-label={id?'Akun saya':'My account'} aria-expanded={account}
              onClick={()=>setAccount(!account)}>
              <UserRound size={21}/><span>{userName?.split(' ')[0]}</span><ChevronDown size={14}/>
            </button>
            {account && <div className="rl-pop">
              <strong>{userName || (id?'Akun saya':'My account')}</strong>
              <small>{userEmail}</small>
              <button onClick={()=>{setAccount(false);setShowSettingsModal(true)}}>
                <Settings size={18}/>{id?'Pengaturan':'Settings'}
              </button>
              {onSignOut && <button id="btn-logout" onClick={()=>{setAccount(false);onSignOut()}}>
                <LogOut size={18}/>{id?'Keluar':'Sign out'}
              </button>}
            </div>}
          </div>}
        </div>

      </div>
    </div>
  );
};

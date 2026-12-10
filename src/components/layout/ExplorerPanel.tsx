import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  File as FileIcon,
  Folder,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ArduinoLogo } from '../icons/ArduinoLogo';
import { PythonLogo } from '../icons/PythonLogo';

interface ExplorerPanelProps {
  files: { [filename: string]: string };
  activeFile: string;
  savedFiles: { [filename: string]: string };
  projectName?: string | null;
  board?: string;
  themeMode: 'light' | 'dark';
  isMobile?: boolean;
  onSelectFile: (filename: string) => void;
  onCreateFile: () => void;
  onOpenFile?: () => void;
  onOpenFolder?: () => void;
  onCloseFile: (filename: string) => void;
  onRenameFile?: (oldName: string, newName: string) => void;
  onCloseFolder?: () => void;
  onHideExplorer: () => void;
}

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  children: TreeNode[];
}

function buildFileTree(filePaths: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const fullPath of filePaths) {
    const parts = fullPath.split('/').filter(Boolean);
    let level = root;
    let currentPath = '';

    parts.forEach((part, idx) => {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFolder = idx < parts.length - 1;
      let existing = level.find((node) => node.name === part && node.isFolder === isFolder);
      if (!existing) {
        existing = { name: part, path: currentPath, isFolder, children: [] };
        level.push(existing);
      }
      if (isFolder) {
        level = existing.children;
      }
    });
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((node) => (node.isFolder ? { ...node, children: sortNodes(node.children) } : node))
      .sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

  return sortNodes(root);
}

export const ExplorerPanel: React.FC<ExplorerPanelProps> = ({
  files,
  activeFile,
  savedFiles,
  projectName,
  board,
  themeMode,
  isMobile = false,
  onSelectFile,
  onCreateFile,
  onOpenFile,
  onOpenFolder,
  onCloseFile,
  onRenameFile,
  onCloseFolder,
  onHideExplorer,
}) => {
  const isDark = themeMode === 'dark';
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [panelWidth, setPanelWidth] = useState<number>(224);
  const resizeStartRef = useRef<{ startX: number; startW: number } | null>(null);

  const visibleFilenames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.keys(files)
      .filter((f) => board !== 'BBC micro:bit' || f.endsWith('.py'))
      .filter((f) => (!q ? true : f.toLowerCase().includes(q)));
  }, [files, board, searchQuery]);

  const tree = useMemo(() => buildFileTree(visibleFilenames), [visibleFilenames]);
  const totalFileCount = Object.keys(files).length;

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folderPath]: !prev[folderPath] }));
  };

  const startResize = (e: React.MouseEvent) => {
    if (isMobile) return;
    e.preventDefault();
    resizeStartRef.current = { startX: e.clientX, startW: panelWidth };

    const onMove = (ev: MouseEvent) => {
      if (!resizeStartRef.current) return;
      const next = Math.max(188, Math.min(340, resizeStartRef.current.startW + (ev.clientX - resizeStartRef.current.startX)));
      setPanelWidth(next);
    };
    const onUp = () => {
      resizeStartRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const beginRename = (filename: string) => {
    if (!onRenameFile) return;
    setRenamingFile(filename);
    setRenameValue(filename.split('/').pop() || filename);
  };

  const commitRename = () => {
    if (!renamingFile || !onRenameFile) {
      setRenamingFile(null);
      return;
    }
    const cleanBase = renameValue.trim().replace(/^\/+|\/+$/g, '');
    if (!cleanBase) {
      setRenamingFile(null);
      return;
    }
    const parts = renamingFile.split('/');
    parts[parts.length - 1] = cleanBase;
    const nextPath = parts.join('/');
    if (nextPath !== renamingFile) {
      onRenameFile(renamingFile, nextPath);
    }
    setRenamingFile(null);
  };

  const handleRequestClose = (filename: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const isUnsaved = files[filename] !== savedFiles[filename];
    if (isUnsaved && !window.confirm(`Berkas "${filename}" memiliki perubahan yang belum disimpan. Tetap tutup?`)) {
      return;
    }
    onCloseFile(filename);
  };

  const renderIcon = (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'py') return <PythonLogo className="w-3.5 h-3.5 flex-shrink-0" />;
    if (ext === 'ino') return <ArduinoLogo className="w-3.5 h-3.5 flex-shrink-0" />;
    const color =
      ext === 'c' || ext === 'h' || ext === 'cpp' || ext === 'hpp'
        ? 'text-sky-500'
        : ext === 'json'
        ? 'text-amber-500'
        : 'text-slate-400';
    return <FileIcon className={`w-3.5 h-3.5 ${color} flex-shrink-0`} />;
  };

  const renderNodes = (nodes: TreeNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.isFolder) {
        const isCollapsed = !!collapsedFolders[node.path] && !searchQuery.trim();
        const folderColor =
          node.name === 'firmware'
            ? 'text-sky-500'
            : node.name === 'python'
            ? 'text-amber-500'
            : 'text-slate-400';

        return (
          <div key={`folder:${node.path}`}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              style={{ paddingLeft: `${8 + depth * 12}px` }}
              className={`w-full flex items-center gap-1.5 pr-2 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer text-left ${
                isDark
                  ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 opacity-70" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 opacity-70" />
              )}
              {isCollapsed ? (
                <Folder className={`w-3.5 h-3.5 flex-shrink-0 ${folderColor}`} />
              ) : (
                <FolderOpen className={`w-3.5 h-3.5 flex-shrink-0 ${folderColor}`} />
              )}
              <span className="truncate">{node.name}</span>
              <span className="ml-auto text-[10px] opacity-50 font-mono">{node.children.length}</span>
            </button>
            {!isCollapsed && (
              <div className="space-y-0.5 mt-0.5">{renderNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const filename = node.path;
      const isActive = filename === activeFile;
      const isUnsaved = files[filename] !== savedFiles[filename];
      const isRenaming = renamingFile === filename;

      return (
        <div
          key={`file:${filename}`}
          onClick={() => !isRenaming && onSelectFile(filename)}
          onDoubleClick={() => beginRename(filename)}
          style={{
            paddingLeft: `${12 + depth * 12}px`,
            ...(isActive
              ? {
                  background: isDark
                    ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.16)'
                    : 'var(--theme-pill-bg, #e0f2fe)',
                  color: isDark
                    ? 'var(--accent-primary, #38bdf8)'
                    : 'var(--theme-pill-text, #075985)',
                  borderColor: isDark
                    ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.34)'
                    : 'var(--theme-pill-border, #bae6fd)',
                }
              : {}),
          }}
          className={`group/file flex items-center gap-2 pr-2 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition relative border ${
            isActive
              ? 'font-semibold'
              : isDark
              ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border-transparent'
              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100/80 border-transparent'
          }`}
          title={filename}
        >
          {renderIcon(filename)}
          {isRenaming ? (
            <input
              type="text"
              value={renameValue}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') setRenamingFile(null);
              }}
              className={`flex-1 min-w-0 text-xs px-1.5 py-0.5 rounded border outline-none ${
                isDark
                  ? 'bg-slate-900 border-sky-500 text-white'
                  : 'bg-white border-sky-400 text-slate-900'
              }`}
            />
          ) : (
            <span className="flex-1 truncate">{node.name}</span>
          )}

          {isUnsaved && !isRenaming && (
            <span className="w-1.5 h-1.5 bg-amber-400 rounded-full flex-shrink-0" title="Belum disimpan" />
          )}

          {!isRenaming && (
            <div className="opacity-0 group-hover/file:opacity-100 flex items-center gap-0.5 transition">
              {onRenameFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    beginRename(filename);
                  }}
                  className="p-0.5 rounded text-slate-400 hover:text-sky-500 hover:bg-sky-500/10 cursor-pointer"
                  title="Ubah Nama Berkas"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => handleRequestClose(filename, e)}
                className="p-0.5 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                title="Tutup Berkas"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      );
    });

  return (
    <div
      style={isMobile ? undefined : { width: `${panelWidth}px` }}
      className={`lab-surface panel-explorer relative ${
        isMobile ? 'absolute inset-y-0 left-0 z-[60] w-72 max-w-[90vw] shadow-xl' : 'flex-shrink-0'
      } flex flex-col select-none overflow-hidden`}
    >
      {/* Header */}
      <div
        className={`h-10 flex items-center justify-between px-3 border-b ${
          isDark ? 'border-white/10' : 'border-slate-200/80'
        }`}
      >
        <span className="text-xs font-bold truncate">Berkas proyek</span>
        <div className="flex items-center gap-0.5">
          {totalFileCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowSearch((s) => !s);
                if (showSearch) setSearchQuery('');
              }}
              className={`p-1 rounded-md transition cursor-pointer ${
                showSearch
                  ? 'text-sky-500 bg-sky-500/10'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
              title="Cari Berkas"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenFolder && (
            <button
              type="button"
              onClick={onOpenFolder}
              className={`p-1 rounded-md transition cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
              title="Buka Folder Lokal"
            >
              <Folder className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenFile && (
            <button
              type="button"
              onClick={onOpenFile}
              className={`p-1 rounded-md transition cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
              title="Buka Berkas Lokal"
            >
              <FileIcon className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onCreateFile}
            className={`p-1 rounded-md transition cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:text-emerald-400 hover:bg-white/5'
                : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50'
            }`}
            title="Tambah Berkas Baru"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onHideExplorer}
            className={`p-1 rounded-md transition cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
            title={isMobile ? 'Tutup berkas proyek' : 'Sembunyikan Explorer'}
          >
            {isMobile ? <X className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Optional Filter Input */}
      {(showSearch || totalFileCount > 6) && (
        <div className="px-2 pt-2">
          <div
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs ${
              isDark
                ? 'bg-slate-900/70 border-slate-700/80 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <Search className="w-3 h-3 text-slate-400 flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter berkas..."
              className="w-full bg-transparent outline-none text-[11px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* File Tree */}
      <div className="flex-1 overflow-y-auto py-2 px-2">
        {totalFileCount === 0 ? (
          <div
            className={`text-[11px] px-3 py-6 text-center leading-relaxed border border-dashed rounded-xl m-1 ${
              isDark
                ? 'border-slate-800 text-slate-400 bg-slate-950/30'
                : 'border-slate-300 text-slate-500 bg-slate-50/70'
            }`}
          >
            Belum ada berkas terbuka.
            <br />
            Buat berkas <span className="font-mono">.ino</span> atau <span className="font-mono">.py</span> untuk memulai.
          </div>
        ) : (
          <div className="space-y-1">
            <div
              className={`text-[10px] font-bold px-2 py-1 tracking-wide uppercase flex items-center justify-between gap-2 ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              <span className="truncate">{projectName || 'PROYEK'}</span>
              {onCloseFolder && (
                <button
                  type="button"
                  onClick={onCloseFolder}
                  className={`text-[10px] px-1.5 py-0.5 rounded cursor-pointer font-sans font-semibold normal-case tracking-normal flex-shrink-0 transition ${
                    isDark
                      ? 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/10'
                      : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
                  }`}
                  title="Tutup Folder Proyek"
                >
                  Tutup
                </button>
              )}
            </div>

            {tree.length === 0 ? (
              <div className="text-[11px] text-slate-400 text-center py-4 italic">
                Tidak ada berkas yang cocok.
              </div>
            ) : (
              <div className="space-y-0.5">{renderNodes(tree, 0)}</div>
            )}
          </div>
        )}
      </div>

      {/* Desktop Drag-to-Resize Handle */}
      {!isMobile && (
        <div
          onMouseDown={startResize}
          title="Geser untuk ubah lebar panel berkas"
          className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-sky-500/30 transition-colors z-10"
        />
      )}
    </div>
  );
};

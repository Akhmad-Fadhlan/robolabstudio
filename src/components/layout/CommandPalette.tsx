import React, { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

export interface CommandItem {
  id: string;
  title: string;
  category: string;
  icon: React.ReactNode;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: CommandItem[];
  themeMode: 'light' | 'dark';
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  commands,
  themeMode
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredCommands = React.useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter(
      cmd => cmd.title.toLowerCase().includes(q) || cmd.category.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  const isDark = themeMode === 'dark';

  return (
    <div
      className={`fixed inset-0 z-[99999] flex items-start justify-center pt-24 px-4 backdrop-blur-sm animate-fadeIn ${
        isDark ? 'bg-black/60' : 'bg-slate-900/30'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden border ${
          isDark ? 'bg-[#0e111b] text-white' : 'bg-white text-slate-900'
        }`}
        style={{
          borderColor: isDark
            ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.3)'
            : 'var(--theme-pill-border, #cbd5e1)',
        }}
        onKeyDown={handleKeyDown}
      >
        {/* Search bar input */}
        <div
          className={`flex items-center px-4 py-3 border-b gap-3 ${
            isDark ? 'border-white/10' : 'border-slate-200/80'
          }`}
        >
          <Search
            className="w-5 h-5 flex-shrink-0"
            style={{ color: 'var(--accent-primary, #0284c7)' }}
          />
          <input
            ref={inputRef}
            type="text"
            placeholder="Ketik perintah atau fitur... (Ctrl + K)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent outline-none text-sm font-medium placeholder-slate-400"
          />
          <button
            onClick={onClose}
            className={`p-1 rounded-lg transition cursor-pointer ${
              isDark
                ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Command list */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              Tidak ada perintah ditemukan untuk &ldquo;{query}&rdquo;
            </div>
          ) : (
            filteredCommands.map((cmd, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => {
                    cmd.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition text-xs select-none border ${
                    isSelected
                      ? 'font-semibold'
                      : isDark
                        ? 'border-transparent hover:bg-white/5 text-slate-300'
                        : 'border-transparent hover:bg-slate-100 text-slate-700'
                  }`}
                  style={
                    isSelected
                      ? {
                          background: isDark
                            ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.16)'
                            : 'var(--theme-pill-bg, #e0f2fe)',
                          borderColor: isDark
                            ? 'rgba(var(--accent-rgb, 56, 189, 248), 0.35)'
                            : 'var(--theme-pill-border, #bae6fd)',
                          color: isDark
                            ? '#f8fafc'
                            : 'var(--theme-pill-text, #075985)',
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="p-1.5 rounded-lg"
                      style={{
                        background: 'rgba(var(--accent-rgb, 14, 165, 233), 0.12)',
                        color: 'var(--accent-primary, #0284c7)',
                      }}
                    >
                      {cmd.icon}
                    </div>
                    <div>
                      <div className="font-semibold">{cmd.title}</div>
                      <div className="text-[10px] opacity-70">{cmd.category}</div>
                    </div>
                  </div>
                  {cmd.shortcut && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-mono ${
                        isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cmd.shortcut}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2 text-[10px] border-t border-white/10 flex items-center justify-between text-slate-400 bg-black/20">
          <span>Navigasi: <kbd className="px-1 bg-white/10 rounded">↑</kbd> <kbd className="px-1 bg-white/10 rounded">↓</kbd> Pilih | <kbd className="px-1 bg-white/10 rounded">Enter</kbd> Jalankan</span>
          <span>RoboLab Command Palette</span>
        </div>
      </div>
    </div>
  );
};

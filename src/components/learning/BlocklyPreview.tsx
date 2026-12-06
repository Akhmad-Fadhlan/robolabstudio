import { useEffect, useRef, useState, useCallback } from 'react';
import * as Blockly from 'blockly';
import { ZoomIn, ZoomOut, Maximize2, Loader2 } from 'lucide-react';

// Singleton promise ensuring standard Blockly blocks + all custom RoboLab blocks
// (defined at module load in BlocklyEditor.tsx) are registered BEFORE domToWorkspace runs.
let blocksReadyPromise: Promise<void> | null = null;

function ensureRoboLabBlocksRegistered(): Promise<void> {
  if (!blocksReadyPromise) {
    blocksReadyPromise = Promise.all([
      import('blockly/blocks'),
      import('../BlocklyEditor'),
    ])
      .then(() => undefined)
      .catch((err) => {
        blocksReadyPromise = null;
        throw err;
      });
  }
  return blocksReadyPromise;
}

interface BlocklyPreviewProps {
  xml: string;
  themeMode?: 'light' | 'dark';
  minHeight?: number;
  maxHeight?: number;
}

export function BlocklyPreview({
  xml,
  themeMode = 'light',
  minHeight = 280,
  maxHeight = 460,
}: BlocklyPreviewProps) {
  const isLight = themeMode === 'light';
  const hostRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [canvasHeight, setCanvasHeight] = useState<number>(minHeight);

  const fitBlocks = useCallback(() => {
    const ws = workspaceRef.current;
    const container = hostRef.current;
    if (!ws || !container) return;

    const bounds = ws.getBlocksBoundingBox();
    const contentW = Math.max(120, bounds.right - bounds.left);
    const contentH = Math.max(60, bounds.bottom - bounds.top);
    const availW = Math.max(260, container.clientWidth - 28);
    const scale = Math.min(0.88, Math.max(0.58, availW / (contentW + 32)));

    const desiredH = Math.min(maxHeight, Math.max(minHeight, Math.ceil(contentH * scale + 44)));
    setCanvasHeight(desiredH);

    requestAnimationFrame(() => {
      if (!workspaceRef.current) return;
      workspaceRef.current.setScale(scale);
      Blockly.svgResize(workspaceRef.current);
      workspaceRef.current.scroll(18 - bounds.left * scale, 18 - bounds.top * scale);
    });
  }, [maxHeight, minHeight]);

  useEffect(() => {
    let cancelled = false;
    const container = hostRef.current;
    if (!container || !xml?.trim()) {
      setStatus('error');
      return;
    }

    setStatus('loading');

    const mount = async () => {
      try {
        await ensureRoboLabBlocksRegistered();
        if (cancelled || !hostRef.current) return;

        // Clean any prior workspace before injecting
        if (workspaceRef.current) {
          workspaceRef.current.dispose();
          workspaceRef.current = null;
        }
        hostRef.current.replaceChildren();

        const workspace = Blockly.inject(hostRef.current, {
          readOnly: true,
          renderer: 'zelos',
          sounds: false,
          media: 'media/',
          move: {
            scrollbars: true,
            drag: true,
            wheel: false,
          },
          zoom: {
            controls: false,
            wheel: false,
            startScale: 0.82,
            maxScale: 1.5,
            minScale: 0.45,
            scaleSpeed: 1.15,
          },
          grid: {
            spacing: 20,
            length: 2,
            colour: isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(148, 163, 184, 0.14)',
            snap: false,
          },
          theme: {
            name: isLight ? 'robolab_preview_light' : 'robolab_preview_dark',
            base: Blockly.Themes.Classic,
            componentStyles: {
              workspaceBackgroundColour: isLight ? '#f8fafc' : '#0b101b',
              scrollbarColour: isLight ? '#cbd5e1' : '#334155',
              scrollbarOpacity: 0.75,
            },
          } as unknown as Blockly.Theme,
        });

        workspaceRef.current = workspace;

        const dom = Blockly.utils.xml.textToDom(xml);
        Blockly.Xml.domToWorkspace(dom, workspace);

        // Organize top-level stacks neatly (setup first, then loop, then helpers)
        const roots = workspace.getTopBlocks(false);
        roots.sort((a, b) => {
          const rank = (type: string) =>
            type === 'arduino_define_pin' || type === 'arduino_define_const'
              ? 0
              : type === 'arduino_setup'
              ? 1
              : type === 'arduino_loop'
              ? 2
              : 3;
          return rank(a.type) - rank(b.type);
        });

        let nextY = 16;
        for (const block of roots) {
          const pos = block.getRelativeToSurfaceXY();
          block.moveBy(16 - pos.x, nextY - pos.y);
          nextY += block.getHeightWidth().height + 24;
        }

        if (cancelled) {
          workspace.dispose();
          workspaceRef.current = null;
          return;
        }

        setStatus('ready');
        requestAnimationFrame(() => {
          if (!cancelled) fitBlocks();
        });
      } catch (err) {
        console.warn('[BlocklyPreview] Gagal merender XML blok:', err);
        if (workspaceRef.current) {
          workspaceRef.current.dispose();
          workspaceRef.current = null;
        }
        if (!cancelled) setStatus('error');
      }
    };

    void mount();

    const resizeObserver = new ResizeObserver(() => {
      if (workspaceRef.current) {
        Blockly.svgResize(workspaceRef.current);
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelled = true;
      resizeObserver.disconnect();
      if (workspaceRef.current) {
        workspaceRef.current.dispose();
        workspaceRef.current = null;
      }
      container.replaceChildren();
    };
  }, [xml, isLight, fitBlocks]);

  const handleZoom = (delta: number) => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const next = Math.min(1.5, Math.max(0.45, ws.scale + delta));
    ws.setScale(next);
    Blockly.svgResize(ws);
  };

  return (
    <div
      className={`relative rounded-xl border overflow-hidden ${
        isLight
          ? 'bg-[#f8fafc] border-slate-200'
          : 'bg-[#0b101b] border-slate-800'
      }`}
    >
      {/* Floating Zoom & Fit Controls */}
      {status === 'ready' && (
        <div
          className={`absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-lg border p-1 backdrop-blur-sm ${
            isLight
              ? 'bg-white/90 border-slate-200 text-slate-700 shadow-xs'
              : 'bg-slate-900/90 border-slate-700 text-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => handleZoom(0.12)}
            title="Perbesar blok"
            className={`p-1 rounded transition cursor-pointer ${
              isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-0.12)}
            title="Perkecil blok"
            className={`p-1 rounded transition cursor-pointer ${
              isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitBlocks}
            title="Sesuaikan tampilan"
            className={`p-1 rounded transition cursor-pointer ${
              isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Loading overlay */}
      {status === 'loading' && (
        <div
          className={`absolute inset-0 z-10 flex items-center justify-center gap-2 text-xs font-medium ${
            isLight ? 'bg-[#f8fafc]/90 text-slate-500' : 'bg-[#0b101b]/90 text-slate-400'
          }`}
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Menyiapkan pratinjau blok...</span>
        </div>
      )}

      {/* Error state */}
      {status === 'error' && (
        <div
          className={`flex items-center justify-center px-4 py-10 text-xs text-center ${
            isLight ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          Pratinjau blok belum tersedia untuk materi ini. Klik &ldquo;Muat ke Editor&rdquo; untuk membuka kode lengkap.
        </div>
      )}

      {/* Live Blockly Read-Only Workspace Host */}
      <div
        ref={hostRef}
        className="w-full transition-[height] duration-200"
        style={{ height: status === 'error' ? 0 : canvasHeight }}
      />
    </div>
  );
}

// ============================================================================
// RoboLab Studio — Sculta WASM CAD Engine Wrapper (Browser Lazy-Load)
// Loads /sculta.wasm (~0.8 MB gzip) only when the user opens AI CAD Studio.
// ============================================================================

import type { ScultaEngine, ScultaExportFormat, ScultaInvariants } from 'sculta-3d';

export interface ScultaEvalResult {
  ok: boolean;
  elapsedMs: number;
  watertight: boolean;
  nonManifoldEdges: number;
  tris: number;
  partCount: number;
  primaryPartName: string;
  sizeMm: [number, number, number] | null;
  stlBytes: Uint8Array | null;
  summaryText: string;
  warnings: string[];
  error?: string;
}

let cachedEnginePromise: Promise<ScultaEngine> | null = null;

async function getEngine(): Promise<ScultaEngine> {
  if (!cachedEnginePromise) {
    cachedEnginePromise = (async () => {
      const { loadSculta } = await import('sculta-3d/edge');
      const wasmUrl = new URL('/sculta.wasm', window.location.origin).toString();
      return loadSculta(fetch(wasmUrl));
    })().catch((err) => {
      cachedEnginePromise = null;
      throw err;
    });
  }
  return cachedEnginePromise;
}

export async function preloadScultaEngine(): Promise<boolean> {
  try {
    await getEngine();
    return true;
  } catch {
    return false;
  }
}

export async function evaluateScultaPipe(
  code: string,
  options: { strict?: boolean; unit?: 'mm' | 'cm' | 'm' } = {}
): Promise<ScultaEvalResult> {
  const started = performance.now();
  const strict = options.strict !== false;
  const unit = options.unit || 'mm';

  if (!code || !code.trim()) {
    return {
      ok: false,
      elapsedMs: 0,
      watertight: false,
      nonManifoldEdges: 0,
      tris: 0,
      partCount: 0,
      primaryPartName: 'part',
      sizeMm: null,
      stlBytes: null,
      summaryText: '',
      warnings: [],
      error: 'Skrip Sculta-Pipe kosong.',
    };
  }

  let session: any = null;
  try {
    const engine = await getEngine();
    session = engine.createSession();
    session.setUnit(unit);
    const obs = session.eval(code, { strict, unit });

    const partNames = Object.keys(obs?.parts || {});
    const primaryName = partNames[partNames.length - 1] || 'model';
    let watertight = true;
    let nonManifold = 0;
    let tris = 0;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (const name of partNames) {
      const inv: ScultaInvariants = obs.parts[name];
      if (!inv) continue;
      if (!inv.watertight) watertight = false;
      nonManifold += inv.non_manifold_edges || 0;
      tris += inv.tris || 0;
      if (Array.isArray(inv.bbox_min) && Array.isArray(inv.bbox_max)) {
        minX = Math.min(minX, inv.bbox_min[0]);
        minY = Math.min(minY, inv.bbox_min[1]);
        minZ = Math.min(minZ, inv.bbox_min[2]);
        maxX = Math.max(maxX, inv.bbox_max[0]);
        maxY = Math.max(maxY, inv.bbox_max[1]);
        maxZ = Math.max(maxZ, inv.bbox_max[2]);
      }
    }

    const sizeMm: [number, number, number] | null =
      Number.isFinite(minX) && Number.isFinite(maxX)
        ? [
            Number((maxX - minX).toFixed(1)),
            Number((maxY - minY).toFixed(1)),
            Number((maxZ - minZ).toFixed(1)),
          ]
        : null;

    if (!obs?.ok || partNames.length === 0) {
      return {
        ok: false,
        elapsedMs: Math.round(performance.now() - started),
        watertight: false,
        nonManifoldEdges: nonManifold,
        tris,
        partCount: partNames.length,
        primaryPartName: primaryName,
        sizeMm,
        stlBytes: null,
        summaryText: obs?.text || '',
        warnings: obs?.warnings || [],
        error: obs?.text || 'Model tidak menghasilkan part valid.',
      };
    }

    const stlBytes = session.exportSceneBytes('stl');
    return {
      ok: true,
      elapsedMs: Math.round(performance.now() - started),
      watertight,
      nonManifoldEdges: nonManifold,
      tris,
      partCount: partNames.length,
      primaryPartName: primaryName,
      sizeMm,
      stlBytes,
      summaryText: obs?.text || '',
      warnings: obs?.warnings || [],
    };
  } catch (err: any) {
    return {
      ok: false,
      elapsedMs: Math.round(performance.now() - started),
      watertight: false,
      nonManifoldEdges: 0,
      tris: 0,
      partCount: 0,
      primaryPartName: 'model',
      sizeMm: null,
      stlBytes: null,
      summaryText: '',
      warnings: [],
      error: String(err?.message || err || 'Gagal mengevaluasi skrip Sculta.'),
    };
  } finally {
    try {
      session?.free?.();
    } catch {}
  }
}

export async function exportScultaFormat(
  code: string,
  format: ScultaExportFormat
): Promise<{ ok: true; bytes: Uint8Array; mime: string } | { ok: false; error: string }> {
  let session: any = null;
  try {
    const engine = await getEngine();
    session = engine.createSession();
    session.setUnit('mm');
    const obs = session.eval(code, { strict: false, unit: 'mm' });
    if (!obs?.ok) {
      return { ok: false, error: obs?.text || 'Gagal memproses skrip Sculta.' };
    }
    const bytes = session.exportSceneBytes(format);
    const mimeMap: Record<string, string> = {
      stl: 'model/stl',
      glb: 'model/gltf-binary',
      '3mf': 'model/3mf',
      step: 'application/step',
      stp: 'application/step',
      svg: 'image/svg+xml',
      png: 'image/png',
      obj: 'text/plain',
    };
    return { ok: true, bytes, mime: mimeMap[format] || 'application/octet-stream' };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err) };
  } finally {
    try {
      session?.free?.();
    } catch {}
  }
}

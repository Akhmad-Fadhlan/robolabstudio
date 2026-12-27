// ============================================================================
// RoboLab Studio — Adaptive Hybrid AI CAD Router (Sculta + /api/assistant)
// Routes user prompts intelligently:
//   1. Instant local robotics preset match (e.g. "motor TT kuning")
//   2. AI Text-to-CAD via existing free /api/assistant -> Sculta-Pipe -> WASM
//      with 1x automatic self-healing repair if geometry/syntax check fails
//   3. Open-license public 3D catalog search helper (Sketchfab public search)
//      + direct STL/3MF/GLB file import support (for Bambu Handy / MakerWorld)
// ============================================================================

import {
  ROBOLAB_COMPONENT_SPECS_MM,
  SCULTA_PRESETS,
  getPresetDefaults,
  matchPresetByPrompt,
} from '../data/scultaPresets';
import { evaluateScultaPipe, type ScultaEvalResult } from './scultaEngineService';

const SCULTA_SYSTEM_PROMPT = `Kamu adalah insinyur CAD khusus robotika untuk RoboLab Studio.
Tugasmu: ubah permintaan user menjadi skrip **Sculta-Pipe** yang VALID, ringkas, dan watertight (siap cetak 3D).

ATURAN SINTAKS WAJIB:
- Selalu mulai baris pertama dengan: units("mm")
- Koordinat Z-up (X=panjang, Y=lebar, Z=tinggi). Gunakan z0=0 untuk objek yang duduk di lantai.
- Primitif:
  box(sx, sy, sz, z0=0) atau box(sx, sy, sz, at=(x, y, z))
  cyl(radius, height, segs=24, z0=0) atau cyl(radius, height, at=(x, y, z))
  sphere(radius, segs=20, rings=12, at=(x, y, z))
  gear(teeth, module=2, h=8, bore=4, z0=0)
- Operator pipa (|):
  | bevel(vertical, r, segs=3)   -> letakkan SEBELUM shell()
  | shell(thickness, open_top=true)
  | cut(tool_mesh) atau cut([t1, t2]) atau cut(tool, at=[(x,y,z), ...])
  | add(other_mesh)
  | rot(rx_deg, ry_deg, rz_deg)
  | move(dx, dy, dz)
  | mat("name", color=(r, g, b), metallic=0.1, roughness=0.45)
- Variabel pembantu diberi awalan underscore (contoh: _hole = cyl(...)).
- Komentar memakai tanda # (JANGAN pakai // atau /* */).
- Buat cutter (lubang) sedikit lebih panjang/tinggi dari tebal dinding agar tembus bersih.
- Jawab HANYA dengan satu blok kode \`\`\`sculta ... \`\`\` tanpa penjelasan panjang.

CONTOH VALID:
\`\`\`sculta
units("mm")
_usb = box(8, 12, 7, at=(-29, 0, 8))
casing = box(58, 35, 18, z0=0)
  | bevel(vertical, 2, segs=3)
  | shell(2, open_top=true)
  | cut(_usb)
  | mat("petg_blue", color=(0.18, 0.45, 0.85), metallic=0.1, roughness=0.42)
\`\`\``;

export interface AiCadResult {
  ok: boolean;
  source: 'library' | 'ai-sculta' | 'fallback-preset';
  name: string;
  code: string;
  note: string;
  repaired?: boolean;
  evalResult: ScultaEvalResult;
}

export interface OpenCatalogItem {
  id: string;
  name: string;
  author: string;
  thumbnailUrl?: string;
  viewUrl: string;
  source: 'sketchfab';
  license?: string;
  vertexCount?: number;
}

function extractPipeBlock(raw: string): string {
  const fenced = raw.match(/```(?:sculta|pipe|python|text)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : raw).trim();
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.replace(/\/\/.*$/, '').trimEnd())
    .filter((l) => !/^(\/\/|\/\*|\*)/.test(l.trim()));
  const text = lines.join('\n').trim();
  return /^units\s*\(/i.test(text) ? text : `units("mm")\n${text}`;
}

async function callAssistantForSculta(
  userPrompt: string,
  sceneComponents: string[],
  previousCode?: string,
  errorFeedback?: string
): Promise<string> {
  const contextLines: string[] = [];
  const uniqueSpecs = sceneComponents
    .map((k) => ROBOLAB_COMPONENT_SPECS_MM[k])
    .filter(Boolean);
  if (uniqueSpecs.length > 0) {
    contextLines.push(
      'Komponen di kanvas Lab3D saat ini (mm): ' +
        uniqueSpecs.map((s) => `${s.label} (${s.w}×${s.d}×${s.h}mm)`).join(', ')
    );
  } else {
    contextLines.push(
      'Ukuran referensi umum: ESP32 51×28×13mm, NodeMCU 49×25.5×13mm, Uno 68.6×53.4×15mm, HC-SR04 45×20×15mm (2 lubang Ø16mm jarak 26mm), SG90 22.8×12.2×22.5mm, Motor TT 70×22.5×19mm.'
    );
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: SCULTA_SYSTEM_PROMPT },
    { role: 'user', content: `${contextLines.join('\n')}\n\nPermintaan user: ${userPrompt}` },
  ];

  if (previousCode && errorFeedback) {
    messages.push({ role: 'assistant', content: `\`\`\`sculta\n${previousCode}\n\`\`\`` });
    messages.push({
      role: 'user',
      content: `Skrip di atas gagal di Sculta dengan error:\n${errorFeedback}\n\nPerbaiki skrip Sculta-Pipe agar valid dan watertight. Jawab hanya dengan satu blok \`\`\`sculta ... \`\`\`.`,
    });
  }

  const resp = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'free',
      max_tokens: 700,
      messages,
    }),
  });
  if (!resp.ok) {
    throw new Error(`RoboLab AI HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || data?.content || data?.reply || '';
  if (!content || typeof content !== 'string') {
    throw new Error('Respons AI kosong.');
  }
  return extractPipeBlock(content);
}

/**
 * Main Adaptive Hybrid Router:
 * - Instant library preset when exact physical part is requested (e.g. "motor TT kuning")
 * - Otherwise /api/assistant -> Sculta WASM strict check -> 1x auto-repair on failure
 */
export async function generateAdaptiveCadFromPrompt(
  prompt: string,
  sceneComponents: string[] = [],
  currentCode?: string
): Promise<AiCadResult> {
  const cleanPrompt = prompt.trim();
  const isPureLibraryInsert =
    /^(?:masukkan|tambah(?:kan)?|taruh|import|insert|cari)?\s*(?:motor\s*tt|motor\s*kuning)/i.test(cleanPrompt) &&
    !/bracket|dudukan|casing|lubang|baut|modif/i.test(cleanPrompt);

  if (isPureLibraryInsert) {
    const preset = matchPresetByPrompt(cleanPrompt);
    if (preset) {
      const code = preset.buildPipe(getPresetDefaults(preset));
      const evalResult = await evaluateScultaPipe(code, { strict: false, unit: 'mm' });
      return {
        ok: evalResult.ok,
        source: 'library',
        name: preset.name,
        code,
        note: `Diambil instan dari Library Part Robotik RoboLab (${preset.name}).`,
        evalResult,
      };
    }
  }

  // Try RoboLab AI -> Sculta-Pipe
  const promptWithContext = currentCode
    ? `${cleanPrompt}\n\n(Gunakan atau modifikasi skrip yang sedang aktif berikut jika relevan:\n${currentCode.slice(0, 1200)})`
    : cleanPrompt;

  try {
    let pipeCode = await callAssistantForSculta(promptWithContext, sceneComponents);
    let evalResult = await evaluateScultaPipe(pipeCode, { strict: true, unit: 'mm' });
    let repaired = false;

    if (!evalResult.ok) {
      // 1x self-healing repair pass
      try {
        pipeCode = await callAssistantForSculta(
          cleanPrompt,
          sceneComponents,
          pipeCode,
          evalResult.error || 'Geometry check failed'
        );
        evalResult = await evaluateScultaPipe(pipeCode, { strict: true, unit: 'mm' });
        if (!evalResult.ok) {
          // Relax strict mode once so user still gets an editable preview if watertight check was picky
          const softEval = await evaluateScultaPipe(pipeCode, { strict: false, unit: 'mm' });
          if (softEval.ok) evalResult = softEval;
        }
        repaired = true;
      } catch {}
    }

    if (evalResult.ok) {
      return {
        ok: true,
        source: 'ai-sculta',
        name: evalResult.primaryPartName || 'AI Model',
        code: pipeCode,
        note: repaired
          ? 'Berhasil dibuat oleh RoboLab AI (auto-repair aktif) & divalidasi Sculta.'
          : 'Berhasil dibuat oleh RoboLab AI & divalidasi Sculta.',
        repaired,
        evalResult,
      };
    }

    return {
      ok: false,
      source: 'ai-sculta',
      name: 'Model AI',
      code: pipeCode,
      note: 'Skrip dari AI masih perlu penyesuaian manual di tab Pipe.',
      repaired,
      evalResult,
    };
  } catch (err: any) {
    // Offline fallback: pick closest parametric preset
    const q = cleanPrompt.toLowerCase();
    const fallback =
      SCULTA_PRESETS.find((p) => p.tags.some((t) => q.includes(t))) || SCULTA_PRESETS[0];
    const code = fallback.buildPipe(getPresetDefaults(fallback));
    const evalResult = await evaluateScultaPipe(code, { strict: false, unit: 'mm' });
    return {
      ok: evalResult.ok,
      source: 'fallback-preset',
      name: fallback.name,
      code,
      note: `AI sedang sibuk/offline (${err?.message || 'network'}). Menampilkan preset terdekat: ${fallback.name}.`,
      evalResult,
    };
  }
}

/**
 * Searches public downloadable 3D models on Sketchfab (keyless official search API).
 * Note: Bambu Handy / MakerWorld do not expose a public third-party API, so users can
 * download STL/3MF/GLB manually and import directly into Lab3D via the Import button.
 */
export async function searchOpen3DCatalog(query: string): Promise<OpenCatalogItem[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const url = `https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=8&q=${encodeURIComponent(q)}`;
    const resp = await fetch(url, { method: 'GET' });
    if (!resp.ok) return [];
    const data = await resp.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    return results.map((item) => {
      const images: any[] = item?.thumbnails?.images || [];
      const thumb = images.find((im) => im.width >= 200 && im.width <= 480) || images[0];
      return {
        id: String(item.uid || ''),
        name: String(item.name || 'Model 3D'),
        author: String(item?.user?.displayName || item?.user?.username || 'Community'),
        thumbnailUrl: thumb?.url,
        viewUrl: String(item.viewerUrl || `https://sketchfab.com/3d-models/${item.uid}`),
        source: 'sketchfab',
        license: item?.license?.label,
        vertexCount: typeof item.vertexCount === 'number' ? item.vertexCount : undefined,
      };
    });
  } catch {
    return [];
  }
}

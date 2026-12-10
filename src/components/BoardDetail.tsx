import { lazy, Suspense, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import type { BoardCatalogItem } from '../data/boardsCatalog';

const BlockPreview = lazy(() => import('./learning/BlocklyPreview').then(m => ({ default: m.BlocklyPreview })));

// Centres of the solder pads in the catalog's 1152 × 864 ESP32 DevKit V1 photo.
const pins = [
  { label: '3V3', x: 48.6, y: 71.6, id: 'Daya', en: 'Power',
    info: ['Sumber 3,3 volt untuk modul yang sesuai. Hubungkan GND modul ke GND board.', '3.3 V supply for compatible modules. Connect module GND to board GND.'], block: '' },
  { label: 'GPIO27', x: 36, y: 40.6, id: 'Input', en: 'Input',
    info: ['Hubungkan tombol antara GPIO27 dan GND. Pilih INPUT_PULLUP di setup. Saat ditekan, tombol terbaca LOW.', 'Connect a button between GPIO27 and GND. Set INPUT_PULLUP in setup. Pressing the button reads LOW.'],
    block: '<block type="pin_digital_read_value"><field name="PIN">27</field></block>' },
  { label: 'GPIO23', x: 78.1, y: 40.8, id: 'Output', en: 'Output',
    info: ['Atur GPIO23 sebagai OUTPUT. Hubungkan GPIO23 melalui resistor 330 Ω ke anoda LED, dan katoda ke GND. HIGH menyalakan LED.', 'Set GPIO23 to OUTPUT. Wire GPIO23 through a 330 Ω resistor to the LED anode and the cathode to GND. HIGH lights the LED.'],
    block: '<block type="pin_digital_write"><field name="PIN">23</field><field name="STATE">HIGH</field></block>' },
];

export function BoardDetail({ board, en, theme, back, select, layoutId }: {
  board: BoardCatalogItem; en: boolean; theme: 'light' | 'dark'; back: () => void; select: () => void; layoutId: string;
}) {
  const [active, setActive] = useState(2);
  const pin = pins[active];
  const explore = board.id === 'esp32-devkit-v1';
  const reduce = useReducedMotion();
  return <section className="clay-detail">
    <button autoFocus type="button" className="clay-filter-pill" onClick={back}><ArrowLeft size={15}/>{en ? 'All boards' : 'Daftar board'}</button>
    <div className="clay-detail-columns">
      <div className="clay-photo-stage clay-detail-stage">
        <div className="clay-detail-photo">
          <motion.img layoutId={reduce ? undefined : layoutId} src={board.image} alt={board.name}/>
          {explore && pins.map((p, i) => <button type="button" key={p.label} aria-label={p.label}
            aria-pressed={i === active} className="clay-pin" style={{left:p.x+'%',top:p.y+'%'}} onClick={() => setActive(i)}/>)}
        </div>
      </div>
      <div className="clay-detail-copy">
        <h3>{board.name}</h3>
        <p>{en ? board.taglineEn : board.taglineId}</p>
        <div className="flex gap-2 flex-wrap">{[board.voltage,board.clock,board.connectivity].map(spec => <span className="clay-spec-pill" key={spec}>{spec}</span>)}</div>
        {explore && <>
          <div className="flex gap-2 flex-wrap" aria-label={en ? 'Pin functions' : 'Fungsi pin'}>{pins.map((p,i) =>
            <button type="button" key={p.label} aria-pressed={i === active} onClick={() => setActive(i)}
              className={'clay-filter-pill'+(i === active ? ' is-active' : '')}>{en ? p.en : p.id}</button>)}</div>
          <p aria-live="polite"><strong>{pin.label}</strong> — {pin.info[en ? 1 : 0]}</p>
          {pin.block && <Suspense fallback={<span>Blockly…</span>}><BlockPreview xml={'<xml>'+pin.block+'</xml>'} themeMode={theme} minHeight={96} maxHeight={140}/></Suspense>}
        </>}
        <button type="button" className="clay-filter-pill is-active" onClick={select}>{en ? 'Use' : 'Gunakan'} {board.shortName}</button>
      </div>
    </div>
  </section>;
}

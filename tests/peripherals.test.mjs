import {stripTypeScriptTypes as ts} from 'node:module'
import {readFileSync as read} from 'node:fs'
const load=async (f,sub)=>import('data:text/javascript;base64,'+Buffer.from(ts(read(new URL('../src/'+(f==='libraryProjectTemplates'?'data':'utils')+'/'+f+'.ts',import.meta.url),'utf8').replace(/^import .*$/gm,sub))).toString('base64'))
globalThis.py=await load('pythonToBlocks','const SERIAL_BAUD_RATES=[9600,115200];')

globalThis.ino=await load('arduinoToBlocks','const {pythonBodyToBlocksXml,escapeXml}=globalThis.py;')
const {LIBRARY_PROJECT_TEMPLATES}=await load('libraryProjectTemplates','const {arduinoToBlocklyXml,arduinoToPython}=globalThis.ino;')
const examples=LIBRARY_PROJECT_TEMPLATES.filter(x=>['DHT sensor library','LiquidCrystal_I2C'].includes(x.libraryName))
import assert from 'node:assert/strict';
const app=read(new URL('../src/App.tsx',import.meta.url),'utf8');
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
const program=ts(between(app,'function parseLcdCall','function App(')+between(app,'const evalExpr =','const ledDimmerXml')+between(app,'const startCodeInterpreter =','const handleBlynkVirtualWrite ='));
const run=new Function('sketch',`
const board='Arduino Uno',isRunningRef={},pinStatesRef={},simulationTimeouts={current:[]},sensorDataRef={current:{temp:26.5,humidity:73}};
let lcd=[],serial='',timers=[];
const setLcdRows=r=>lcd=r,setPinStates=f=>f({}),setTerminalLogs=()=>{},setInteractiveTerminalLogs=()=>{},setSerialRawOutput=f=>serial=f(serial),setTimeout=(f,n)=>timers.push(f);
`+program+`
startCodeInterpreter(sketch);
let first=lcd;
for(let n=0;n<6 && timers.length;n++)timers.shift()();
return {lcd,first,serial};
`);
import compiler from '../server/arduino-sketch.cjs';
import engine from '../server/cloud-compiler.cjs';
const editor=read(new URL('../src/components/BlocklyEditor.tsx',import.meta.url),'utf8');
assert.equal(examples.length,3);
for(const p of examples){
  const lcd=p.components.includes('lcd'),dht=p.components.includes('dht11');
  assert.equal((p.xml.match(/<statement name="STACK">/g)||[]).length,2);
  assert.doesNotMatch(p.xml,/type="(?:custom_|serial_print")/);
  assert.equal(globalThis.ino.arduinoToBlocklyXml(p.ino),p.xml);
  const {serial,lcd:rows}=run(p.ino);
  for(const t of ['dht_init','dht_read_temp','dht_read_humi','lib_display_begin','lib_display_setcursor','lib_display_print']){
    assert.ok(editor.includes('<block type="'+t+'"'));
    assert.equal(p.xml.includes('type="'+t+'"'),t.startsWith('dht')?dht:lcd);
  }
  if(dht)assert.match(serial,/Temp: 26.5 C  RH: 73 %/);
  if(lcd&&dht)assert.deepEqual(rows.map(x=>x.trim()),['Temp: 26.5 C','RH: 73 %']);
  if(lcd&&!dht){assert.equal(rows[0].trim(),'RoboLab Studio');assert.match(rows[1],/^ms: \d+/)}
  assert.ok(compiler.needsNativeEspCompiler(p.ino,[]));
  const fallback=await engine.compileWithCloudEngine({board:'ESP32 DevKit V1',files:{'main.ino':p.ino}});
  assert.equal(fallback.code,'NATIVE_COMPILER_REQUIRED');
  console.log('PASS',p.name);
}
assert.equal(compiler.needsNativeEspCompiler('// #include <DHT.h>\nvoid loop(){}',[]),false);

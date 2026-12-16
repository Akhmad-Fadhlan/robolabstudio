import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const editor=read('components/BlocklyEditor.tsx'),app=read('App.tsx');
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
const js=src=>stripTypeScriptTypes(src);
const block=(type,fields={},inputs={})=>({type,getFieldValue:k=>fields[k],getInputTargetBlock:k=>inputs[k],isEnabled:()=>true,getNextBlock:()=>null});
const number=NUM=>block('math_number',{NUM});
const output=(VALUE,PIN=5)=>block('pin_analog_write',{PIN:String(PIN)},{VALUE});
const generator=js(between(editor,'  const getBlockValue =','  const guideWords ='));
const definition=between(editor,'"type": "pin_analog_write"','"helpUrl"');
assert.ok(definition.includes('analogWrite( %1 , %2 );'));
assert.doesNotMatch(definition,/FREQ|Hz/);
assert.match(editor,/<block type="pin_analog_write"><value name="VALUE"><shadow type="math_number"><field name="NUM">128/);
const expr=block('math_arithmetic',{OP:'DIVIDE'},{A:block('pin_analog_read',{PIN:'A0'}),B:number(4)});
for(const board of ['Arduino Uno','ESP32 DevKit V1']){
  const emit=new Function('board',generator+';return b=>generateBlockCode(b,"","arduino").trim()')(board);
  for(const n of [0,1,127,128,254,255])assert.equal(emit(output(number(n))), 'analogWrite(5, '+n+');');
  assert.equal(emit(output()),'analogWrite(5, 128);');
  assert.equal(emit(output(expr,9)),'analogWrite(9, (analogRead(A0) / 4));');
}
const convert=async src=>import('data:text/javascript;base64,'+Buffer.from(js(src)).toString('base64'));
const py=await convert(read('utils/pythonToBlocks.ts').replace(/^import .*$/gm,'const SERIAL_BAUD_RATES=[115200];'));
globalThis.pwmParser=py;
const ino=await convert(read('utils/arduinoToBlocks.ts').replace(/^import .*$/gm,'const {pythonBodyToBlocksXml,escapeXml}=globalThis.pwmParser;'));
delete globalThis.pwmParser;
for(const v of ['0','128','255','analogRead(A0) / 4']){
  const xml=ino.arduinoToBlocklyXml('void setup() {\n}\nvoid loop() {\n analogWrite(9, '+v+');\n}');
  assert.match(xml,/type="pin_analog_write"/);
  assert.match(xml,/<field name="PIN">9<\/field>/);
  if (v.includes('analogRead'))assert.match(xml,/DIVIDE/);
  else assert.ok(xml.includes('name="NUM">'+v+'<'),xml);
}
const match=new Function('trimmed',between(app,'const arduinoAnalogWriteMatch =','if (pythonAnalogWriteMatch)')+'return arduinoAnalogWriteMatch;');
const sim=js('function run(){'+between(app,'const evalExpr =','const evalPrintArgs =')+
  between(app,'const readSimulatedAnalog =','const executeBlock =')+
  between(app,'let { pin, val } = item.value as { pin: string, val: any };',"} else if (item.type === 'blynk_begin')")+'} run();');
const simulate=new Function('item','pinStatesRef','executionVars','setPinStates','setTerminalLogs','next','simulationStartedAt','virtualMillisBonus',sim);
for(const adc of [0,512,1023]){
 const data=match('analogWrite(9, (analogRead(A0) / 4));');
 assert.equal(data[2],'(analogRead(A0) / 4)');
 let pins={A0:adc,A9:99};
 simulate({value:{pin:data[1],val:data[2],arduino:true}},{current:pins},{},f=>pins=f(pins),()=>{},()=>{},0,0);
 assert.equal(pins.D9,Math.trunc(adc/4));
 assert.equal(pins.A9,99);
}
console.log('PASS Uno and ESP32 block generator, INO import, sensor expressions and PWM output');

// Run with Node 24: node tests/serial-upload.test.mjs
import { stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../src/services/webSerialService.ts', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '');
const listeners = {};
let prompts = 0, otherOpens = 0, ports = [];
const info = () => ({usbVendorId:0x1a86,usbProductId:0x7523});
const board = {getInfo:info, async open(){throw Error('busy')}};
const other = {getInfo:info,async open(){otherOpens++}};
const serial = {
  addEventListener(name,fn){listeners[name]=fn},
  async requestPort(){prompts++;return board},
  async getPorts(){return ports}
};
Object.defineProperty(globalThis,'navigator',{value:{serial},configurable:true});
const service = await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const selected = await service.requestWebSerialPort();
const address = selected.address;
const ensure = () => service.ensureWebSerialPort(address,true);
assert.equal((await service.ensureWebSerialPort(address)).port,board);
ports = [other,board];
const otherAddress=(await service.ensureWebSerialPort('none',false,115200,false));
assert.equal(otherAddress,null);
await service.ensureWebSerialPort('WebUSB-999 (CH340)',false,115200,false);
ports=[board,other];
assert.match((await ensure()).openError,/sibuk/);
assert.equal(otherOpens,0);
assert.equal(prompts,1);
const hang=()=>new Promise(()=>{});
const reader={read:hang,async cancel(){},releaseLock(){}};
const writer={write:hang,releaseLock(){}};
Object.assign(board,{
  readable:{getReader:()=>reader}, writable:{getWriter:()=>writer},
  setSignals:hang,async close(){}
});
assert.equal((await ensure()).port,board);
for(const stage of ['reset ESP','mengirim data ESP']){
  const result=await service.flashEspViaWebSerial(board,[],()=>{},'ESP32');
  assert.equal(result.success,false);
  assert.ok(result.error.includes(stage),result.error);
  board.setSignals=async()=>{};
}
listeners.disconnect({target:board});
ports=[other];
assert.match((await ensure()).openError,/terputus/);
assert.equal(otherOpens,0);
assert.equal(prompts,1);
console.log('PASS selected USB, delayed enumeration, identical devices, busy port, reset/write timeouts and disconnect');

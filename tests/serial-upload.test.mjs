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
assert.match((await ensure()).openError,/busy/);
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

// Accelerated USB transport, with the same clock for performance.now and timer deadlines.
const realTimeout=globalThis.setTimeout, realClock=performance;
const speed=50;
globalThis.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms/speed,...args);
globalThis.performance={now:()=>realClock.now()*speed};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function flash(mode){
  let deliver, writes=0;
  const logs=[], progress=[];
  const rx={read:()=>new Promise(resolve=>{deliver=resolve}),cancel:async()=>deliver({done:true}),releaseLock(){}};
  const tx={releaseLock(){},async write(packet){
    const opcode=packet[2];
    if(opcode===4)return;
    if(opcode===3){
      writes++;
      if(mode==='silent')return;
      await delay(6000);
    }
    const response=Uint8Array.from([192,1,opcode,2,0,0,0,0,0,0,0,192]);
    if(mode==='reject'&&opcode===3){response[9]=1;response[10]=5}
    if(opcode===2||opcode===3){
      setTimeout(()=>deliver({value:response.slice(0,5)}),1000);
      setTimeout(()=>deliver({value:response.slice(5)}),opcode===2?35000:11000);
    }else deliver({value:response});
  }};
  const port={getInfo:info,readable:{getReader:()=>rx},writable:{getWriter:()=>tx},async close(){},async setSignals(){}};
  const result=await service.flashEspViaWebSerial(port,[{offset:65536,dataBase64:Buffer.alloc(2049).toString('base64')}],l=>logs.push(l.text),'ESP32',n=>progress.push(n));
  return {result,progress,writes,logs};
}
try {
  const slow=await flash('slow');
  assert.ok(slow.result.success,JSON.stringify(slow));
  assert.equal(slow.writes,3);
  assert.deepEqual(slow.progress,[76,87,99]);
  assert.ok(slow.logs.some(l=>l.includes('Menunggu konfirmasi')));
  for(const mode of ['silent','reject']){
    const bad=await flash(mode);
    assert.equal(bad.result.success,false);
    assert.match(bad.result.error,mode==='silent'?/Timeout/:/0x5/);
    assert.equal(bad.writes,1);
    assert.deepEqual(bad.progress,[]);
  }
  console.log('PASS slow erase, slow writes, fragmented replies, progress, missing ACK and ROM errors');
} finally {
  globalThis.performance=realClock;
  globalThis.setTimeout=realTimeout;
}

// Real Web Streams, controlled USB and compiler. A manual monitor start can overlap Upload.
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
assert.doesNotMatch(app,/startWebSerialMonitor\s*\(/);
let opens=0, closes=0, compiled=0, resetFail=false;
const device={
  getInfo:()=>({usbVendorId:0x10c4}),
  async open(){
    opens++;
    await delay(15);
    let rx;
    this.readable=new ReadableStream({start(controller){rx=controller}});
    this.writable=new WritableStream({write(packet){
      const op=packet[2];
      rx.enqueue(Uint8Array.from([192,1,op,2,0,0,0,0,0,0,0,192]));
      if(op===4)resetFail=true;
    }});
  },
  async setSignals(){if(resetFail)throw new Error('reset unavailable')},
  async close(){
    assert.ok(!this.readable.locked&&!this.writable.locked);
    closes++;this.readable=null;this.writable=null;resetFail=false;
  }
};
serial.requestPort=async()=>device;
const picked=await service.requestWebSerialPort();
const savedFetch=globalThis.fetch;
const logs=[];
globalThis.fetch=async url=>{
  if(!String(url).endsWith('/api/compile'))return new Response('',{status:404});
  assert.equal(device.readable,null);
  compiled++;
  return Response.json({success:true,binaryType:'esp-bin',partitions:[{offset:0,dataBase64:'AQID'}]});
};
const start=()=>service.startWebSerialMonitor(picked.address,115200,()=>{});
const upload=()=>service.executeWebHardwareAction({board:'ESP32 DevKit V1',action:'upload',port:picked.address,fileExt:'ino',files:{'main.ino':'void setup(){} void loop(){}'},onLog:l=>logs.push(l.text)});
try{
  const pending=start();
  const first=upload();
  assert.equal((await start()).success,false);
  assert.equal((await pending).success,true);
  for(const result of [await first,await upload()])assert.ok(result.success,JSON.stringify({result,logs}));
  assert.equal(opens,3);assert.equal(closes,3);assert.equal(compiled,2);
  assert.ok(logs.some(l=>l.includes('Reset otomatis gagal')));
  assert.ok(!logs.some(l=>/tutup serial monitor/i.test(l)));
  device.open=async()=>{throw new DOMException('denied','NotAllowedError')};
  const denied=await service.ensureWebSerialPort(picked.address,true);
  assert.match(denied.openError,/Izin USB ditolak/);
  console.log('PASS monitor race, two uploads, clean locks, deferred open, reset warning and permission denial');
}finally{globalThis.fetch=savedFetch}

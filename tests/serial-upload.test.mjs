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
let channel;
globalThis.document={};
globalThis.BroadcastChannel=class {constructor(){channel=this} postMessage(){}};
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
for(const stage of ['reset ESP','sinkronisasi ROM ESP (SYNC)']){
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
  let bytes=[];
  const tx={releaseLock(){},async write(chunk){
    assert.ok(chunk.length<=512);
    bytes.push(...chunk);
    if(bytes.at(-1)!==192)return;
    const packet=bytes;bytes=[];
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
// Decode escaped SLIP bytes independently. Reject the second block and check
// that a replay never changes its checksum, sequence, padding or payload.
async function checksumTest(failures){
  const frames=[],progress=[],sizes=[],logs=[];
  let rx,frame=[],rejected=0,largest=0;
  const payload=Buffer.alloc(2100,0xdb);
  payload[1024]=0xc0;
  const port={getInfo:info,async setSignals(){},async close(){},
    readable:new ReadableStream({start(c){rx=c}}),
    writable:new WritableStream({write(chunk){
      largest=Math.max(largest,chunk.length);
      frame.push(...chunk);
      if(frame.at(-1)!==192)return;
      const bytes=[];
      for(let i=1;i<frame.length-1;i++){
        const b=frame[i];
        bytes.push(b===219?(frame[++i]===220?192:219):b);
      }
      frame=[];
      const data=Buffer.from(bytes);
      const op=data[1];
      let error=0;
      if(op===3){
        const seq=data.readUInt32LE(12);
        frames.push(seq);sizes.push(largest);
        const expected=Buffer.alloc(1024,255);
        payload.copy(expected,0,seq*1024,(seq+1)*1024);
        assert.deepEqual(data.subarray(24),expected);
        assert.equal(data.readUInt32LE(4),expected.reduce((v,b)=>v^b,239));
        if(seq===1 && rejected++<failures)error=7;
      }
      largest=0;
      if(op!==4)rx.enqueue(Uint8Array.from([192,1,op,4,0,0,0,0,0,error?1:0,error,0,0,192]));
    }})};
  const result=await service.flashEspViaWebSerial(port,[{offset:65536,dataBase64:payload.toString('base64')}],l=>logs.push(l.text),'ESP32',n=>progress.push(n));
  assert.equal(result.success,failures<3,JSON.stringify(result));
  assert.deepEqual(frames,failures===3?[0,1,1,1]:failures===2?[0,1,1,1,2]:[0,1,1,2]);
  assert.equal(sizes[2],256);
  if(failures>=2)assert.equal(sizes[3],128);
  assert.deepEqual(progress,failures===3?[76]:[76,87,99]);
  if(failures===3)assert.match(result.error,/ROM 0x07.*blok #2/);
}
for(const failures of [1,2,3])await checksumTest(failures);
console.log('PASS ROM 0x07 retry, SLIP escaping, payload, padding, checksum and progress');
// Drop the response immediately after 6 of 10 confirmed blocks (85% overall).
async function stalledWrite(opcode, mode) {
  let opens=0, closes=0, aborts=0, erases=0, resetAt=0;
  const logs=[];
  const port={getInfo:info,connected:true,async setSignals(){resetAt=performance.now()},async open(){
    opens++;
    let rx, frame=[];
    this.readable=new ReadableStream({start(c){rx=c}});
    this.writable={getWriter(){return {
      releaseLock(){},async abort(){aborts++},
      async write(chunk){
        frame.push(...chunk);
        const op=frame[2];
        if(mode==='recover' && opens===2 && op===8 && performance.now()-resetAt<500)return hang();
        if(op===opcode && (opens===1 || mode==='persistent')){
          if(mode==='disconnect')port.connected=false;
          if(mode!=='slow')return hang();
          await delay(5500);
        }
        if(frame.at(-1)!==192)return;
        if(op===2)erases++;
        frame=[];
        if(op!==4)rx.enqueue(Uint8Array.from([192,1,op,2,0,0,0,0,0,0,0,192]));
      }
    }}};
  },async close(){
    closes++;
    if(mode==='busy')throw Error('busy');
    this.readable=this.writable=null;
  }};
  const result=await service.flashEspViaWebSerial(port,[{offset:4096,dataBase64:'AQID'}],entry=>logs.push(entry.text),'ESP32');
  assert.ok(logs.some(line=>line.includes('ESP USB v2.5')));
  if(mode==='busy')assert.match(result.error,/Port belum berhasil ditutup/);
  assert.equal(result.success,['slow','recover'].includes(mode),JSON.stringify(result));
  assert.equal(opens,['slow','disconnect','busy'].includes(mode)?1:2);
  assert.equal(closes,opens);
  assert.equal(aborts,mode==='slow'?0:mode==='persistent'?2:1);
  if(opcode===8||opcode===13)assert.equal(erases,result.success?1:0);
}
for(const op of [8,13,2,3])await stalledWrite(op,'recover');
for(const mode of ['slow','disconnect','persistent','busy'])await stalledWrite(8,mode);
console.log('PASS delayed SYNC, stalled SYNC/SPI_ATTACH/erase/data, bounded retries and failed close');
async function recoveryTest(mode){
  let opens=0,closed=0,frames=[],begin=[],progress=[],chunks=0;
  const port={getInfo:info,connected:true,async setSignals(){},
    async open(){
      opens++;
      let rx,bytes=[];
      this.readable=new ReadableStream({start(c){rx=c}});
      this.writable=new WritableStream({write(chunk){
        if(opens===2)chunks++;
        bytes.push(...chunk);
        if(bytes.at(-1)!==192)return;
        const opcode=bytes[2];
        if(opcode===2)begin.push(bytes[23]);
        const seq=bytes[13];
        bytes=[];
        if(opcode===4)return;
        if(opcode===2 && mode==='erase' && opens===1 && begin.length===2)return;
        if(opcode===2 && mode==='eraseReject' && begin.length===2){
          rx.enqueue(Uint8Array.from([192,1,2,2,0,0,0,0,0,1,8,192]));return;
        }
        if(opcode===3){
          frames.push([opens,seq]);
          if((seq===5 && opens===1)||(mode==='silent' && opens===2 && seq===1)){
            if(mode==='disconnect')port.connected=false;
            if(mode==='reader')rx.close();
            if(mode==='partial')rx.enqueue(Uint8Array.from([192,1,3,2]));
            if(mode!=='reject')return;
          }
        }
        const reject=mode==='reject'&&opcode===3&&seq===5;
        rx.enqueue(Uint8Array.from([192,1,opcode,2,0,0,0,0,0,reject?1:0,5,192]));
      }});
    },
    async close(){closed++;this.readable=null;this.writable=null}
  };
  const parts=[1,9].map((n,i)=>({offset:i?65536:4096,dataBase64:Buffer.alloc(1024*n,192).toString('base64')}));
  const result=await service.flashEspViaWebSerial(port,parts,()=>{},'ESP32',n=>progress.push(n));
  if(!mode.startsWith('erase'))assert.ok(progress.includes(85));
  assert.equal(closed,opens);
  const ok=['recover','erase','partial','reader'].includes(mode);
  assert.equal(result.success,ok,JSON.stringify(result));
  if(ok||mode==='silent'){
    assert.equal(opens,2);
    assert.deepEqual(begin,[0,1,1]);
    assert.ok(chunks>20);
    assert.deepEqual(frames.filter(([n])=>n===2).map(([,seq])=>seq),Array.from({length:mode==='erase'?9:ok?5:2},(_,i)=>i));
  }else assert.equal(opens,1);
  assert.equal(progress.at(-1),ok?99:mode==='eraseReject'?68:85);
}
for(const mode of ['recover','silent','disconnect','reject','erase','eraseReject','partial','reader'])await recoveryTest(mode);
console.log('PASS 85% lost ACK, bounded restart, preserved partition, disconnect and ROM rejection');
// Recreate the reported offsets, payload sizes and lost replies. The 64 bytes
// are synthetic; no real device payloads are captured or logged.
async function largeFirmwareTest(){
  const parts=[[4096,23520],[32768,3072],[65536,952480]].map(([offset,size],i)=>{
    const bytes=Buffer.alloc(size);
    for(let k=0;k<size;k++)bytes[k]=(k*17+(k>>10)+i)&255;
    return {offset,bytes,dataBase64:bytes.toString('base64')};
  });
  const flash=Buffer.alloc(1100000,255), starts=[],logs=[];
  const losses=new Set([0x19000,0x1f800]);
  let sessions=0;
  const port={getInfo:info,connected:true,async setSignals(){},async open(){
    sessions++;
    let rx,frame=[],base=0,seq=0;
    this.readable=new ReadableStream({start(c){rx=c}});
    this.writable=new WritableStream({write(chunk){
      frame.push(...chunk);
      if(frame.at(-1)!==192)return;
      const decoded=[];
      for(let i=1;i<frame.length-1;i++){
        const b=frame[i];
        decoded.push(b===219?(frame[++i]===220?192:219):b);
      }
      frame=[];
      const data=Buffer.from(decoded),op=data[1];
      if(op===4)return;
      if(op===2){
        base=data.readUInt32LE(20);seq=0;starts.push(base);
        assert.equal(base%4096,0);
        const erase=data.readUInt32LE(8);
        flash.fill(255,base,base+Math.ceil(erase/4096)*4096);
      }
      if(op===3){
        assert.equal(data.readUInt32LE(12),seq);
        const at=base+1024*seq++;
        if(at!==0x1f800||!losses.has(at))data.copy(flash,at,24);
        if(losses.delete(at)){
          rx.enqueue(Buffer.alloc(64,0x55));return;
        }
        if(at===0x20000)rx.enqueue(Buffer.alloc(64,0x55));
      }
      rx.enqueue(Uint8Array.from([192,1,op,4,0,0,0,0,0,0,0,0,0,192]));
    }});
  },async close(){this.readable=null;this.writable=null}};
  const result=await service.flashEspViaWebSerial(port,parts,l=>logs.push(l.text),'ESP32 DevKit V1');
  assert.ok(result.success,result.error);
  assert.equal(sessions,3);
  assert.deepEqual(starts,[4096,32768,65536,0x19000,0x1f000]);
  for(const p of parts)assert.ok(p.bytes.equals(flash.subarray(p.offset,p.offset+p.bytes.length)));
  for(const block of [37,63])assert.ok(logs.some(l=>l.includes('#'+block+'/931')&&l.includes('64 byte masuk')));
  console.log('PASS 952480-byte firmware, 64-byte noise at blocks 37 and 63, both ACK loss cases and byte-for-byte flash comparison');
}
const scaledTimeout=globalThis.setTimeout;
globalThis.setTimeout=(fn,ms,...args)=>{
  if(ms===2||ms===4){queueMicrotask(()=>fn(...args));return}
  return scaledTimeout(fn,ms,...args);
};
try{await largeFirmwareTest()}finally{globalThis.setTimeout=scaledTimeout}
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
    let bytes=[];
    this.writable=new WritableStream({write(chunk){
      bytes.push(...chunk);
      if(bytes.at(-1)!==192)return;
      const op=bytes[2];bytes=[];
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
  device.getInfo=()=>({usbVendorId:4292,usbProductId:60000});
  ports=[device,{getInfo:device.getInfo}];
  assert.ok((await start()).success);
  const request={data:{type:'release',key:'4292/60000'}};
  await channel.onmessage(request);
  assert.ok(device.readable);
  ports=[device];
  await channel.onmessage(request);
  assert.equal(device.readable,null);
  assert.ok((await start()).success);
  const beforeStop=closes;
  const oldClose=device.close;
  device.close=async function(){await delay(2000);await oldClose.call(this)};
  await Promise.all([service.stopWebSerialMonitor(),service.stopWebSerialMonitor(),service.stopWebSerialMonitor()]);
  assert.equal(closes,beforeStop+1);
  assert.equal(device.readable,null);
  device.close=oldClose;
  const originalOpen=device.open;
  let attempts=0;
  device.open=async function(){
    if(++attempts<=4)throw new DOMException('Failed to open serial port.','NetworkError');
    await originalOpen.call(this);
  };
  assert.ok((await upload()).success);
  assert.equal(attempts,5);
  assert.ok(logs.some(l=>l.includes('perangkat yang sama')));
  const previousCloses=closes;
  device.open=async()=>{attempts++;throw new DOMException('Failed to open serial port.','NetworkError')};
  const blocked=await service.flashEspViaWebSerial(device,[],()=>{},'ESP32');
  assert.match(blocked.error,/6 percobaan/);
  assert.equal(attempts,11);
  assert.equal(closes,previousCloses);
  assert.equal(otherOpens,0);
  console.log('PASS concurrent monitor shutdown, delayed USB release, persistent NetworkError and no close of unopened port');
  device.open=async()=>{throw new DOMException('denied','NotAllowedError')};
  const denied=await service.ensureWebSerialPort(picked.address,true);
  assert.match(denied.openError,/Izin USB ditolak/);
  console.log('PASS monitor race, two uploads, clean locks, deferred open, reset warning and permission denial');
}finally{globalThis.fetch=savedFetch}
globalThis.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms/speed,...args);
globalThis.window={location:{hostname:'robolabstudios.vercel.app'},prompt:()=>null};
device.open=async()=>{throw new DOMException('Failed to open serial port.','NetworkError')};
const sent=[];
globalThis.fetch=async(url,opt)=>{
  const path=new URL(url,'https://robolabstudios.vercel.app').pathname;
  if(path==='/api/health')return Response.json({ok:true,bridge:true});
  if(path==='/api/ports')return Response.json({ports:[{address:'COM9',isBluetooth:true},{address:'COM4'},{address:'COM6'}]});
  if(path==='/api/compile')return Response.json({success:true,binaryType:'esp-bin',partitions:[{offset:0,dataBase64:'AQID'}]});
  if(path==='/api/upload-local'){
    sent.push(JSON.parse(opt.body).port);
    return Response.json({success:true,port:'COM6'});
  }
  return Response.json({},{status:404});
};
try{
  for(const choice of [null,'COM9','com6']){
    window.prompt=()=>choice;
    const result=await upload();
    assert.equal(result.success,choice==='com6',JSON.stringify({result,logs:logs.slice(-4)}));
  }
  assert.deepEqual(sent,['COM6']);
  console.log('PASS blocked WebUSB, cancelled and invalid selections, explicit COM6 via Bridge');
}finally{globalThis.fetch=savedFetch;delete globalThis.window}
globalThis.window={location:{hostname:'robolabstudios.vercel.app'}};
let choose=true, native=false, invalid=false, localWrites=0;
const opcodes=[], usbWrites=[], timings=[];
document.body={append(){}};
document.createElement=()=>({style:{},remove(){},append(...items){this.items=items},showModal(){this.items[choose?3:2].onclick()}});
const esp8266={getInfo:info,async setSignals(){},async open(){
  let rx,bytes=[];
  this.readable=new ReadableStream({start(c){rx=c}});
  this.writable=new WritableStream({write(chunk){
    usbWrites.push(chunk.length);bytes.push(...chunk);
    if(bytes.at(-1)!==192)return;
    const op=bytes[2];opcodes.push(op);bytes=[];
    if(op!==4)rx.enqueue(Uint8Array.from([192,1,op,2,0,0,0,0,0,0,0,192]));
  }});
},async close(){this.readable=this.writable=null}};
serial.requestPort=async()=>esp8266;
globalThis.fetch=async(url,opt)=>{
  const path=new URL(url,'https://robolabstudios.vercel.app').pathname;
  if(path==='/api/health')return Response.json({ok:true,bridge:true});
  if(path==='/api/compile')return Response.json({success:true,cloudCompiled:!native,binaryType:'esp-bin',partitions:[{offset:invalid?4096:0,dataBase64:Buffer.alloc(1024,192).toString('base64')}]});
  if(path==='/api/upload-local'){assert.equal(JSON.parse(opt.body).port,'COM4');localWrites++;return Response.json({success:true})}
  return Response.json({},{status:404});
};
const blynkUpload=()=>service.executeWebHardwareAction({board:'ESP8266 NodeMCU',action:'upload',port:'COM4',fileExt:'ino',files:{'main.ino':'#include <BlynkSimpleEsp8266.h>\nvoid setup(){} void loop(){Blynk.run();}'},onLog:e=>timings.push(e.text)});
try{
  choose=false;assert.equal((await blynkUpload()).success,false);
  choose=true;invalid=true;assert.equal((await blynkUpload()).success,false);
  assert.deepEqual(opcodes,[]);
  invalid=false;const res=await blynkUpload();assert.ok(res.success,res.error);
  assert.equal(usbWrites.length,4);assert.ok(usbWrites[2]>2048);assert.deepEqual(opcodes,[8,2,3,4]);assert.equal(localWrites,0);
  native=true;assert.ok((await blynkUpload()).success);assert.equal(localWrites,1);
  for(const stage of ['Kompilasi dan penerimaan firmware','Upload melalui Web Serial','Upload melalui Bridge'])assert.ok(timings.some(line=>line.startsWith(stage)),stage);
  console.log('PASS Blynk ESP8266 cloud USB selection, cancel, invalid offset and native COM4');
}finally{globalThis.fetch=savedFetch;delete globalThis.window;globalThis.setTimeout=realTimeout}

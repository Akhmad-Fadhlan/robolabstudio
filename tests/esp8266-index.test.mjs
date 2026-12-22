import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire,stripTypeScriptTypes} from 'node:module';
const index='https://arduino.esp8266.com/stable/package_esp8266com_index.json';
const require=createRequire(import.meta.url);
const root=mkdtempSync(join(tmpdir(),'robolab-index-'));
try {
 if(process.platform!=='win32'){
  const cli=join(root,'arduino-cli');
  Object.assign(process.env,{HOME:root,TMPDIR:root,ROBOLAB_ARDUINO_CLI:cli,LOCALAPPDATA:root});
  delete process.env.VERCEL;
  for(const file of ['arduino-sketch.cjs','compile-server.cjs'])copyFileSync(new URL('../server/'+file,import.meta.url),join(root,file));
  writeFileSync(cli,`#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),args=process.argv.slice(2);
fs.appendFileSync(path.join(__dirname,'calls'),args.slice(0,2).join(' ')+'\\n');
if(args.filter(a=>a==='--additional-urls').length!==1 || args[args.indexOf('--additional-urls')+1]!=='${index}') process.exit(3);
const platform=path.join(process.env.ARDUINO_DIRECTORIES_DATA,'packages/esp8266/hardware/esp8266/3.1.2');
if(process.env.MOCK_OFFLINE==='1')process.exit(1);
if(args[1]==='install'){
 if(args[2]!=='esp8266:esp8266')process.exit(4);
 fs.mkdirSync(platform,{recursive:true});
 for(const name of ['boards.txt','platform.txt'])fs.writeFileSync(path.join(platform,name),'test');
}
if(args[0]==='compile'){
 if(!fs.existsSync(platform)||!args.includes('esp8266:esp8266:nodemcuv2'))process.exit(5);
 fs.writeFileSync(path.join(args[args.indexOf('--build-path')+1],'RoboLabSketch.ino.bin'),'fixture');
}`,{mode:0o755});
  const api=require(join(root,'compile-server.cjs'));
  const request={board:'NodeMCU / ESP8266',files:{'firmware/main.ino':'void setup(){} void loop(){}'}};
  process.env.MOCK_OFFLINE='1';
  const offline=await api.handleCompileRequest(request);
  assert.equal(offline.success,false);
  assert.match(offline.error,/Indeks ESP8266/);
  delete process.env.MOCK_OFFLINE;
  const result=await api.handleCompileRequest(request);
  assert.ok(result.success,result.error);
  assert.equal(result.partitions[0].offset,0);
  request.files['firmware/main.ino']+='\n// next';
  assert.ok((await api.handleCompileRequest(request)).success);
  assert.deepEqual(readFileSync(join(root,'calls'),'utf8').trim().split('\n'),['core update-index','core install','core update-index','core install','compile --fqbn','compile --fqbn']);
 }
 const src=readFileSync(new URL('../src/services/webSerialService.ts',import.meta.url),'utf8').replace(/^import .*$/gm,'');
 const service=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
 const logs=[{text:"Platform 'esp8266:esp8266' not found: platform not installed",type:'error'}];
 for(const stream of [false,true]){
  globalThis.fetch=async url=>{
   if(url.includes('/api/health'))return Response.json({ok:true,bridge:true});
   const result={success:false,error:'Kompilasi gagal.',logs};
   return stream?new Response([JSON.stringify({type:'log',data:logs[0]}),JSON.stringify({type:'result',data:result}),''].join('\n'),{headers:{'Content-Type':'application/x-ndjson'}}):Response.json(result);
  };
  const response=await service.executeWebHardwareAction({board:'NodeMCU / ESP8266',port:'COM4',action:'verify',fileExt:'ino',files:{'main.ino':'void setup(){} void loop(){}'},onLog(){}});
  assert.match(response.error,/Perbaiki ESP8266/);
 }
 console.log('PASS ESP8266 index, offline failure, first install, reuse, JSON and streamed diagnostics');
}finally{rmSync(root,{recursive:true,force:true})}

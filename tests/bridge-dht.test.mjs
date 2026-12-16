import { stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../src/services/webSerialService.ts', import.meta.url),'utf8').replace(/^import .*$/gm,'');
const service = await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
globalThis.window = { location:{ hostname:'robolabstudios.vercel.app' } };
const calls = [];
const sketch = '#include <DHT.h>\nDHT dht(4,DHT11);\nvoid setup(){dht.begin();Serial.begin(115200UL);}\nvoid loop(){Serial.println(dht.readTemperature());}';
globalThis.fetch = async (url, options) => {
  const endpoint = new URL(url);
  assert.equal(endpoint.hostname,'127.0.0.1');
  if (endpoint.pathname === '/api/health') return Response.json({ok:true,bridge:true});
  // Emulate preflight against existing Bridge releases.
  const headers = new Headers(options.headers);
  for (const name of headers.keys()) {
    if (!['content-type','accept','authorization'].includes(name)) throw Error('CORS rejected '+name);
  }
  assert.match(headers.get('accept'),/application\/x-ndjson/);
  calls.push(endpoint.pathname);
  const body = JSON.parse(options.body);
  if (endpoint.pathname === '/api/compile') assert.equal(body.files['main.ino'], sketch);
  else assert.equal(body.port,'COM4');
  return new Response(JSON.stringify({type:'result',data:{success:true}})+'\n',{headers:{'Content-Type':'application/x-ndjson'}});
};
for (const action of ['verify','upload']) {
  const result = await service.executeWebHardwareAction({board:'ESP32 DevKit V1',port:'COM4',action,fileExt:'ino',files:{'main.ino':sketch},onLog(){}});
  assert.equal(result.success,true,result.error);
}
assert.deepEqual(calls,['/api/compile','/api/compile','/api/upload-local']);
console.log('PASS DHT verify + local upload with legacy bridge CORS');

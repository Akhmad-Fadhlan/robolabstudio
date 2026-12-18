import { stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../src/services/webSerialService.ts', import.meta.url),'utf8').replace(/^import .*$/gm,'');
const service=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
const editor=readFileSync(new URL('../src/components/BlocklyEditor.tsx',import.meta.url),'utf8');
const fragment=editor.slice(editor.indexOf("const auth = authBlock?.type"),editor.indexOf('generatedCode += `#define BLYNK_TEMPLATE_ID'));
const generate=new Function('authBlock','getBlockValue',fragment+';return auth');
const token='dummy_Test-123456789';
for(const input of [token,token+'"','"'+token+'"',' “'+token+'” ']){
  assert.equal(generate({type:'text',getFieldValue:()=>input}),JSON.stringify(token));
}
assert.equal(generate({type:'variables_get'},()=> 'MY_AUTH'),'MY_AUTH');
const logs=[];
const expected='#define BLYNK_AUTH_TOKEN "'+token+'"';
let captured;
globalThis.fetch=async(url,init)=>{
  if(String(url).includes('/api/health'))return Response.json({ok:true,bridge:true});
  captured=JSON.parse(init.body).files['main.ino'];
  return Response.json({success:false,error:captured.includes(token)?token:'compile failed',logs:[{type:'error',text:'5 | '+expected+'"'}]});
};
for(const [source,want] of [[expected+'"',expected],[expected,expected],[expected+'" // note',expected+' // note'],['#define BLYNK_AUTH_TOKEN MY_AUTH','#define BLYNK_AUTH_TOKEN MY_AUTH']]){
  const files={'main.ino':source};
  const result=await service.executeWebHardwareAction({board:'ESP8266',port:'COM4',action:'verify',fileExt:'ino',files,onLog:e=>logs.push(e.text)});
  assert.equal(captured,want);
  assert.equal(files['main.ino'],source);
  if(source.includes(token))assert.ok(!result.error.includes(token));
  assert.ok(!logs.join('').includes(token));
}
console.log('PASS Blynk block quotes, legacy sketch repair, macro preservation, redaction');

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
import {transpileInoToRuntimeScript as compile} from '../server/cloud-compiler.cjs';
import {execFileSync} from 'node:child_process';
const emit=new Function('board',generator+';return getBlockValue')('Arduino Uno');
const pin=PIN=>block('pin_digital_read',{PIN:String(PIN)});
const logic=(OP,A,B)=>block('logic_operation',{OP},{A,B});
const py=await import('data:text/javascript;base64,'+Buffer.from(js(read('utils/pythonToBlocks.ts').replace(/^import .*$/gm,'const SERIAL_BAUD_RATES=[115200];'))).toString('base64'));
globalThis.logicParser=py;
const ino=await import('data:text/javascript;base64,'+Buffer.from(js(read('utils/arduinoToBlocks.ts').replace(/^import .*$/gm,'const {pythonBodyToBlocksXml,escapeXml}=globalThis.logicParser;'))).toString('base64'));
const ops=expr=>[...py.parseExpression(expr).matchAll(/<field name="OP">(AND|OR)<\/field>/g)].map(x=>x[1]);
assert.deepEqual(ops('a or b and c'),['OR','AND']);
assert.deepEqual(ops('(a || b) && c'),['AND','OR']);
assert.deepEqual(ops('a||b&&c'),['OR','AND']);
assert.deepEqual(ops('"x and y"'),[]);
const runtime=(body,inputs)=>{
 const script=compile('void setup() {\n}\nvoid loop() {\n'+body+'\n}');
 const stack=[];let active=true;const writes=[];
 for(const line of script.split('\n')){
   if(line.startsWith('IF:')){
     const match=line.match(/^IF:digitalRead\((\d+)\)(?: == 1)?$/);
     assert.ok(match,line);
     stack.push(active);active=active&&inputs[match[1]];
   }else if(line==='ELSE')active=stack.at(-1)&&!active;
   else if(line==='ENDIF')active=stack.pop();
   else if(active&&line.startsWith('DWRITE:5:'))writes.push(Number(line.slice(-1)));
 }
 assert.equal(stack.length,0);
 return writes;
};
let cpp='int a,b,c;int digitalRead(int i){return i==2?a:i==3?b:c;} int main(){';
for(const [op,table] of [['AND',[0,0,0,1]],['OR',[0,1,1,1]]]){
 const tree=logic(op,pin(2),pin(3));
 const expr=emit(tree,'arduino');
 const imported=ino.arduinoToBlocklyXml('void setup() {\n}\nvoid loop() {\nif '+expr+' {\ndigitalWrite(5,HIGH);\n}\n}');
 assert.ok(imported.includes('>'+op+'</field>'),imported);
 assert.equal(imported.match(/type="pin_digital_read"/g)?.length,2,imported);
 const xml=py.parseExpression(emit(tree,'python'));
 assert.ok(xml.includes('>'+op+'</field>'));
 assert.equal(xml.match(/type="pin_digital_read"/g)?.length,2,xml);
 for(let i=0;i<4;i++){
   const inputs={2:i>>1,3:i%2,4:0};
   cpp+='a='+inputs[2]+';b='+inputs[3]+';if('+expr+'!='+table[i]+')return 1;';
   assert.deepEqual(runtime('if '+expr+' {\ndigitalWrite(5,HIGH);\n} else {\ndigitalWrite(5,LOW);\n}',inputs),[table[i]]);
   const compare=pinNo=>block('robolab_logic_compare',{OP:'EQ'},{A:pin(pinNo),B:number(1)});
   const compared=emit(logic(op,compare(2),compare(3)),'arduino');
   assert.deepEqual(runtime('if '+compared+' {digitalWrite(5,1);} else {digitalWrite(5,0);}',inputs),[table[i]]);
   assert.deepEqual(runtime('digitalWrite(5,'+expr+');',inputs),[table[i]]);
 }
}
for(let i=0;i<8;i++){
 const a=i>>2,b=(i>>1)&1,c=i&1;
 const cond='digitalRead(2) || digitalRead(3) && digitalRead(4)';
 assert.deepEqual(runtime('if ('+cond+') { digitalWrite(5,1); } else if (digitalRead(3)) { digitalWrite(5,2); } else { digitalWrite(5,0); }',{2:a,3:b,4:c}),[a||b&&c?1:b?2:0]);
}
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'robolab-logic-'));
try{
 const exe=join(dir,'logic');
 execFileSync('g++',['-x','c++','-','-o',exe],{input:cpp+'}'});
 execFileSync(exe);
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('PASS AND/OR generated C++, Python block import, cloud IF, digitalWrite, precedence and else-if');

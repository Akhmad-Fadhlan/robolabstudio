// node --experimental-strip-types --test tests/classroom.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {grades,project,rubric,sheet} from '../src/components/classroomCore.ts'
test('manual and weighted grading',()=>{
 assert.equal(rubric('Nilai:100').length,1)
 assert.equal(rubric('Fungsi: 60\nKode: 40')[1].max,40)
 for(const s of ['F:90','F:-10\nG:110','F: 50.5\nG:49.5','F:invalid'])assert.throws(()=>rubric(s))
})
test('published latest attempts, zero counts, missing and draft excluded',()=>{
 const data={tasks:['a','b','c','d'].map(id=>({id})),students:[{student:'u',display_name:'Ali'},{student:'v',display_name:'Adi'}],work:[
 ['a',0,true],['a',50,true],['b',90,true],['c',40,false],['c',50,true]
 ].map(([task,total,published])=>({task,student:'u',grade:{total,published}}))}
 assert.deepEqual(grades(data),[['Ali',0,90,'—','—',45],['Adi','—','—','—','—','—']])
})
test('Excel values are inert text and numeric cells',()=>{
 const xml=sheet([['=1+1','A&B<>',0]])
 assert.match(xml,/<t>=1\+1<\/t>/);assert.match(xml,/A&amp;B&lt;&gt;/);assert.match(xml,/<v>0<\/v>/)
})
test('source and block state round trip; reject unsafe file paths',()=>{
 const p={files:{'firmware/main.ino':'void setup(){}'},activeFile:'firmware/main.ino',xmls:{'firmware/main.ino':'<xml/>'},board:'ESP32',sync:{}}
 assert.deepEqual(project(JSON.parse(JSON.stringify(p))),p)
 for(const name of ['../a','C:/a','/a','__proto__','a/../x'])assert.throws(()=>project({...p,files:{...p.files,[name]:'x'}}))
})

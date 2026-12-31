export type Project={files:Record<string,string>,xmls:Record<string,string>,sync:Record<string,boolean>,activeFile:string,board:string}
export type Task={id:string,title:string,instructions:string,max_versions:number,due:string,hasStarter:boolean,rubric:{label:string,max:number}[]}
export type Work={id:string,student:string,task:string,version:number,sent:string,grade?:{total:number,scores:number[],feedback:string,published:boolean}}
export type Data={teacher:boolean,archived:boolean,invite:string,students:{student:string,display_name:string}[],tasks:Task[],work:Work[]}
export function project(p:Project){
  if(!p || typeof p.board!=='string'||p.board.length>100||typeof p.activeFile!=='string'||!Object.prototype.hasOwnProperty.call(p.files,p.activeFile))throw Error('Berkas aktif tidak ditemukan.')
  for(const [kind,map] of Object.entries({files:p.files,xmls:p.xmls,sync:p.sync})){
    if(!map||typeof map!=='object'||Array.isArray(map))throw Error('Format proyek tidak sesuai.')
    for(const [name,value] of Object.entries(map)){
      if(!name||name.length>240||/^[\\/]|[:\\\x00-\x1f]|(^|\/)(\.\.?|__proto__|constructor|prototype)(\/|$)/.test(name)||typeof value!==(kind==='sync'?'boolean':'string'))throw Error('Nama atau isi berkas tidak valid.')
    }
  }
  return {board:p.board,files:p.files,xmls:p.xmls,sync:p.sync,activeFile:p.activeFile}
}
export function rubric(text:string){
  const rows=text.trim().split('\n').map(line=>{
    const split=line.lastIndexOf(':')
    return {label:line.slice(0,split).trim(),max:Number(line.slice(split+1))}
  })
  if(rows.some(x=>!x.label||!Number.isInteger(x.max)||x.max<1)||rows.reduce((a,b)=>a+b.max,0)!==100)throw Error('Gunakan format Kriteria: poin dengan total 100.')
  return rows
}
export function grades(data:Data){
  return data.students.map(s=>{
    const marks=data.tasks.map(t=>data.work.find(w=>w.student===s.student&&w.task===t.id)?.grade)
    const points=marks.filter(g=>g?.published).map(g=>g!.total)
    return [s.display_name,...marks.map(g=>g?.published?g.total:'—'),points.length?Math.round(points.reduce((a,b)=>a+b,0)/points.length*100)/100:'—']
  })
}
export function sheet(rows:(number|string)[][]){
  const escape=(s:string)=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map(row=>'<row>'+row.map(x=>typeof x==='number'?'<c><v>'+x+'</v></c>':'<c t="inlineStr"><is><t>'+escape(x)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'
}
export async function download(rows:(number|string)[][]){
  const {default:Zip}=await import('jszip')
  const zip=new Zip()
  const base='http://schemas.openxmlformats.org/'
  const rel=(target:string,type:string)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+base+'officeDocument/2006/relationships/'+type+'" Target="'+target+'"/></Relationships>'
  zip.file('[Content_Types].xml','<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
  zip.file('_rels/.rels',rel('xl/workbook.xml','officeDocument'))
  zip.file('xl/workbook.xml','<workbook xmlns="'+base+'spreadsheetml/2006/main" xmlns:r="'+base+'officeDocument/2006/relationships"><sheets><sheet name="Nilai" sheetId="1" r:id="rId1"/></sheets></workbook>')
  zip.file('xl/_rels/workbook.xml.rels',rel('worksheets/sheet1.xml','worksheet'))
  zip.file('xl/worksheets/sheet1.xml',sheet(rows))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(await zip.generateAsync({type:'blob'}))
  a.download='RoboLab-Nilai.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

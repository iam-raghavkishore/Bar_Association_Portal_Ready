import { enc } from './core.js';
import { QRCode, QRLevel } from './qr.js';

const pdfText = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').replace(/[\\()]/g,'\\$&');
function fold(value,width = 93) {
  return String(value ?? '').split(/\r?\n/).flatMap((paragraph) => {
    const result = [];
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && line.length + word.length + 1 > width) { result.push(line); line = ''; }
      if (word.length > width) {
        for (let i = 0; i < word.length; i += width) result.push(word.slice(i,i + width));
      } else line += (line ? ' ' : '') + word;
    }
    result.push(line);
    return result;
  });
}
function qrPaint(value) {
  const qr = new QRCode(-1,QRLevel.M);
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const unit = 98 / count;
  const output = ['1 g 432 44 114 114 re f', '0 g'];
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (qr.isDark(row,col)) output.push(`${(440 + col * unit).toFixed(3)} ${(52 + (count - 1 - row) * unit).toFixed(3)} ${(unit + .01).toFixed(3)} ${(unit + .01).toFixed(3)} re f`);
  }
  return output.join('\n');
}
export function makePdf(issuer,title,lines,{url,preview = false,fillable = false} = {}) {
  const escaped = [issuer,title];
  const body = lines.flatMap((line) => fold(line));
  const pages = [];
  while (body.length || !pages.length) pages.push(body.splice(0,url || fillable ? 34 : 42));
  const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const children = [];
  for (let p = 0; p < pages.length; p++) {
    const text = pages[p];
    const stream = ['0.05 0.11 0.18 rg 0 741 595 101 re f', '0.88 0.73 0.47 rg 0 738 595 3 re f',
      `BT /F2 11 Tf 1 g 48 800 Td (${pdfText(escaped[0])}) Tj ET`];
    const titleLines = fold(escaped[1],51).slice(0,2);
    titleLines.forEach((line,i) => stream.push(`BT /F2 20 Tf 1 g 48 ${769-i*22} Td (${pdfText(line)}) Tj ET`));
    if (preview) stream.push('BT /F2 9 Tf 0.54 0.27 0.12 rg 48 706 Td (PRIVATE PREVIEW - SAMPLE DOCUMENT) Tj ET');
    text.forEach((line,index) => stream.push(`BT /F1 10.5 Tf 0.12 0.19 0.28 rg 48 ${686 - 14 * index} Td (${pdfText(line)}) Tj ET`));
    if (url && p === 0) stream.push(qrPaint(url), 'BT /F1 8 Tf 0.12 0.19 0.28 rg 433 36 Td (Scan to verify this record) Tj ET');
    stream.push(`BT /F1 8 Tf 0.25 g 48 34 Td (Page ${p+1} of ${pages.length}) Tj ET`);
    const bytes = stream.join('\n') + '\n';
    const pageId = objects.length + 1;
    children.push(pageId + ' 0 R');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId+1} 0 R >>`,
      `<< /Length ${bytes.length} >>\nstream\n${bytes}endstream`);
  }
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Count ${children.length} /Kids [${children.join(' ')}] >>`;
  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (const [idx,obj] of objects.entries()) {
    offsets.push(output.length);
    output += `${idx+1} 0 obj\n${obj}\nendobj\n`;
  }
  const xpos = output.length;
  output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const byte of offsets.slice(1)) output += String(byte).padStart(10,'0') + ' 00000 n \n';
  return output + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xpos}\n%%EOF\n`;
}
export function csv(rows) {
  const protect = (value) => /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
  return '\ufeff' + rows.map((row) => row.map((value) => '"' + protect(String(value ?? '')).replaceAll('"','""') + '"').join(',')).join('\r\n');
}
export function parseCsv(content) {
  const rows = [];
  let line = [];
  let cell = '';
  let quoting = false;
  content = content.replace(/^\ufeff/,'');
  for (let a = 0; a < content.length; a++) {
    const char = content[a];
    if (char === '"') {
      if (quoting && content[a+1] === '"') { cell += '"'; a++; }
      else quoting = !quoting;
    } else if (char === ',' && !quoting) { line.push(cell); cell = ''; }
    else if (char === '\n' && !quoting) { line.push(cell.replace(/\r$/,'')); rows.push(line); line = []; cell = ''; }
    else cell += char;
  }
  if (quoting) return [];
  if (cell || line.length) rows.push([...line,cell]);
  const header = rows.shift()?.map((x) => x.trim().toLowerCase());
  if (!header || new Set(header).size !== header.length) return [];
  return rows.filter((row) => row.some((cell) => cell !== '')).map((row) => Object.fromEntries(header.map((key,i) => [key,row[i]?.trim() || ''])));
}
const xml = (value) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,(c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const crcTable = Array.from({length:256},(_,i) => {
  let crc = i;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  return crc;
});
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ -1) >>> 0;
}
function zip(files) {
  const chunks = [], directory = [];
  let pointer = 0, dirSize = 0;
  for (const [file,content] of Object.entries(files)) {
    const name = enc.encode(file), bytes = enc.encode(content), checksum = crc32(bytes);
    const record = new Uint8Array(30 + name.length);
    const local = new DataView(record.buffer);
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true);
    local.setUint32(14,checksum,true);
    local.setUint32(18,bytes.length,true);
    local.setUint32(22,bytes.length,true);
    local.setUint16(26,name.length,true);
    record.set(name,30);
    const entry = new Uint8Array(46 + name.length);
    const central = new DataView(entry.buffer);
    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    central.setUint16(6,20,true);
    central.setUint16(14,33,true);
    central.setUint32(16,checksum,true);
    central.setUint32(20,bytes.length,true);
    central.setUint32(24,bytes.length,true);
    central.setUint16(28,name.length,true);
    central.setUint32(42,pointer,true);
    entry.set(name,46);
    chunks.push(record,bytes);
    directory.push(entry);
    pointer += record.length + bytes.length;
    dirSize += entry.length;
  }
  const finish = new Uint8Array(22);
  const end = new DataView(finish.buffer);
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,directory.length,true);
  end.setUint16(10,directory.length,true);
  end.setUint32(12,dirSize,true);
  end.setUint32(16,pointer,true);
  const output = new Uint8Array(pointer + dirSize + 22);
  let pos = 0;
  for (const chunk of [...chunks,...directory,finish]) { output.set(chunk,pos); pos += chunk.length; }
  return output;
}
export function xlsx(rows) {
  const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const part = 'http://schemas.openxmlformats.org/package/2006';
  const data = rows.map((row,i) => `<row r="${i+1}">${row.map((value,j) => {
    const ref = String.fromCharCode(65+j) + (i+1);
    return typeof value === 'number' && Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml':`<Types xmlns="${part}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels':`<Relationships xmlns="${part}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`<workbook xmlns="${spreadsheet}" xmlns:r="${rel}"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':`<Relationships xmlns="${part}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${spreadsheet}"><sheetData>${data}</sheetData></worksheet>`
  });
}

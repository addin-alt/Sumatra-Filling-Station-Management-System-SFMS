import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { fail } from './validation.js';
import { stationBranding } from './branding.js';

const money=value=>`BDT ${(value/100).toFixed(2)}`;
const date=value=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'});
export const publicUrl=(baseUrl,reference)=>`${baseUrl}/transaction/${reference}`;

// =====================================================
// SECTION: QR CODE GENERATION
// =====================================================
export function qrImage(baseUrl,reference) { return QRCode.toBuffer(publicUrl(baseUrl,reference),{width:220,margin:2,errorCorrectionLevel:'M'}); }

// =====================================================
// SECTION: UNPAID SLIP GENERATION AND PAID RECEIPT GENERATION
// =====================================================
export async function transactionPdf(sale,kind,baseUrl) {
  if (!['slip','receipt'].includes(kind)) fail('Unknown document type.',404);
  if (kind === 'receipt' && sale.payment_status !== 'PAID') fail('A paid receipt is available only after settlement.',409);
  const paid=kind==='receipt',qr=await qrImage(baseUrl,sale.slip_number);
  const pdf=new PDFDocument({size:'A5',margin:32,info:{Title:paid?'SFMS paid receipt':'SFMS unpaid slip'}});
  const chunks=[];
  const finished=new Promise((resolve,reject)=>{pdf.on('data',chunk=>chunks.push(chunk));pdf.on('end',()=>resolve(Buffer.concat(chunks)));pdf.on('error',reject);});
  const branding=stationBranding(),textX=32+branding.size+12;
  pdf.image(branding.image,32,32,{fit:[branding.size,branding.size],align:'center',valign:'center'});
  pdf.font('Helvetica-Bold').fontSize(17).fillColor('#123c36').text(sale.station.name,textX,32,{width:pdf.page.width-32-textX});
  pdf.font('Helvetica').fontSize(9).fillColor('#475569').text(sale.station.address,{width:pdf.page.width-32-textX});
  pdf.x=32;pdf.y=Math.max(pdf.y,32+branding.size)+12;
  pdf.font('Helvetica-Bold').fontSize(18).fillColor(paid?'#166534':'#92400e').text(paid?'PAID RECEIPT':'UNPAID FUEL SLIP').moveDown(.5);
  pdf.fillColor('#172a32').font('Helvetica').fontSize(9);
  const rows=[['Slip / sale reference',sale.slip_number],...(paid?[['Receipt number',sale.receipt_number]]:[]),['Sale time (Asia/Dhaka)',date(sale.finalized_at)],
    ['Fuel',sale.fuel_name],['Pump / nozzle',`${sale.pump_number} / ${sale.nozzle_number}`],['Quantity',`${(sale.quantity_ml/1000).toFixed(3)} litres`],
    ['Locked price per litre',money(sale.price_poisha)],['Total',money(sale.total_poisha)],
    ...(paid?[['Payment method',sale.payment.method==='DIGITAL'?'DIGITAL - SANDBOX SIMULATION':'CASH'],['Confirmation time',date(sale.payment.confirmed_at)],['Outstanding balance',money(0)]]:[])];
  for (const [label,value] of rows) { pdf.font('Helvetica-Bold').text(label,{continued:true});pdf.font('Helvetica').text(`: ${value}`).moveDown(.4); }
  pdf.moveDown(.4);
  if (!paid) pdf.fontSize(8).text('Original unpaid slip. Current settlement status is available through the QR code.');
  pdf.fontSize(8).text('University demonstration. No tax or discount applied.').moveDown(.5);
  const y=pdf.y;
  pdf.image(qr,32,y,{width:86});
  pdf.text('Scan to view this transaction.\nKeep this reference private.',130,y+12,{width:220});
  pdf.moveDown().text('Reprints retain the original document reference.',130,pdf.y,{width:220});
  pdf.end(); return finished;
}

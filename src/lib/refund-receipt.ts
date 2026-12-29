import {jsPDF} from 'jspdf';
import type {RefundReceipt} from './refunds';

// Document generated from authenticated, confirmed refund history; no tax invoice or transfer proof.
export function createRefundReceipt(record:RefundReceipt){
 if(record.status!=='confirmed'||!record.confirmedAt)throw new Error('Refund not confirmed');
 const pdf=new jsPDF({format:'a4',unit:'mm'});
 const fee=Math.round((record.feeAmount??0)*100),amount=Math.round(record.amount*100);
 const money=(cents:number)=>(cents/100).toFixed(2)+' MAD';
 pdf.setFillColor(39,25,65);pdf.rect(0,0,210,42,'F');
 pdf.setTextColor(255,255,255);pdf.setFontSize(24);pdf.setFont('helvetica','bold');pdf.text('TIXORA',18,18);
 pdf.setFontSize(15);pdf.text('Reçu de remboursement',18,31);
 pdf.setTextColor(32,28,44);pdf.setFont('helvetica','normal');pdf.setFontSize(10);
 pdf.text('Référence du remboursement : '+record.id,18,56);
 pdf.text('Référence de commande : '+record.orderId,18,64);
 pdf.text('Date de confirmation : '+record.confirmedAt,18,72);
 pdf.text('Billets annulés : '+record.quantity,18,80);
 pdf.setDrawColor(220,215,230);pdf.line(18,90,192,90);
 pdf.setFontSize(12);
 pdf.text('Prix payé des billets annulés',18,104);pdf.text(money(amount+fee),192,104,{align:'right'});
 pdf.text('Frais d’annulation',18,116);pdf.text(money(fee),192,116,{align:'right'});
 pdf.setFillColor(238,233,252);pdf.roundedRect(18,125,174,20,2,2,'F');
 pdf.setFont('helvetica','bold');pdf.text('Montant remboursé confirmé',22,137);pdf.text(money(amount),188,137,{align:'right'});
 pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.text('Confirmation enregistrée dans TIXORA. Ce document ne constitue pas',18,158);
 pdf.text('une preuve bancaire ni une facture fiscale.',18,164);
 return pdf;
}

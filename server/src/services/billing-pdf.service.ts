import { formatAmount, type BillingInvoice, type BillingSettings } from '@artinu/shared';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '@/config/env';
import { invoiceSoftCopyUrl } from '@/services/billing.service';
import { amountInWords } from '@/services/invoice.service';

/**
 * The billing PDF pack, laid out after ARTINU's own documents:
 *
 *   1. Service Terms & Conditions - on a client's first invoice
 *   2. "Your Space. Their Stage." - the thank-you letter
 *   3. The invoice - every photograph by its ID, the total, and a UPI code
 *      with the amount already filled in
 *
 * Drawn with PDFKit on the server, so the file is the same whoever downloads
 * it and needs no browser print dialog. Fonts are Poppins and the ARTINU
 * wordmark, as in the originals; both are embedded (and subset) in the PDF.
 */

const ASSETS = path.join(env.serverRoot, 'assets');
const FONT = {
  regular: path.join(ASSETS, 'fonts', 'Poppins-Regular.ttf'),
  medium: path.join(ASSETS, 'fonts', 'Poppins-Medium.ttf'),
  semibold: path.join(ASSETS, 'fonts', 'Poppins-SemiBold.ttf'),
  bold: path.join(ASSETS, 'fonts', 'Poppins-Bold.ttf'),
};
const WORDMARK = path.join(ASSETS, 'billing', 'artinu-wordmark.png');
const COLLAGE = path.join(ASSETS, 'billing', 'letter-collage.jpg');

const PAGE = { width: 595.28, height: 841.89, margin: 42 };
const INK = '#111111';
const SOFT = '#4a4a4a';
const MUTED = '#8a8a8a';
const LINE = '#d6d6d6';
const CONTENT_W = PAGE.width - PAGE.margin * 2;

type Doc = PDFKit.PDFDocument;

/** "**bold** and plain" - the originals set key phrases in bold. */
function rich(doc: Doc, text: string, x: number, y: number, options: PDFKit.Mixins.TextOptions & { size?: number }) {
  const size = options.size ?? 9;
  // PDFKit drops the leading space of a continued fragment, which glued the
  // word after a bold phrase to it ("rotatedeach"). Carry the space inside.
  const parts = text
    .replace(/\*\* /g, ' **')
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean);
  doc.fontSize(size).fillColor(SOFT);
  doc.x = x;
  doc.y = y;
  parts.forEach((part, index) => {
    const bold = part.startsWith('**');
    doc.font(bold ? 'bold' : 'regular').fillColor(bold ? INK : SOFT);
    const content = bold ? part.slice(2, -2) : part;
    if (index === 0) doc.text(content, x, y, { ...options, continued: index < parts.length - 1 });
    else doc.text(content, { ...options, continued: index < parts.length - 1 });
  });
}

const dmy = (date: string | null) => (date ? date.slice(0, 10).split('-').reverse().join('.') : '');
const dmySlash = (date: string | null) => {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${Number(d)}/${Number(m)}/${y}`;
};
const rupees = (value: number) => formatAmount(value);

function brandHeader(doc: Doc, title?: string) {
  const width = 150;
  doc.image(WORDMARK, (PAGE.width - width) / 2, 36, { width });
  doc.font('regular').fontSize(8.5).fillColor(INK).text('TURN WALLS INTO STORIES', 0, 36 + width * (145 / 380) + 3, { width: PAGE.width, align: 'center', characterSpacing: 0.4 });
  if (title) doc.font('regular').fontSize(14).fillColor(INK).text(title, 0, doc.y + 6, { width: PAGE.width, align: 'center', characterSpacing: 0.3 });
}

// ── 1. Terms & Conditions ───────────────────────────────────────────────────

const TERMS: [string, string][] = [
  ['SERVICE SCOPE', "ARTINU will install and maintain curated photo frames at the client's venue. Only the photographic prints inside the frames will be **rotated** each month, between the **1st and 5th**. From the **25th** of the previous month, ARTINU will share a **selection** of photographs via email or WhatsApp for the client to choose from."],
  ['PLAN OR FRAME CHANGES', 'Any request to **change** the frame **size, number of frames, or subscription plan** must be communicated to ARTINU by the **20th** of the preceding month.'],
  ['PAYMENT', 'Payment must be completed **on or before** the scheduled **rotation date** each month.'],
  ['OWNERSHIP & CARE', 'The frames remain the **property of ARTINU**. The client agrees to take reasonable **care of the frames** and all installed items. Any **damage** caused by negligence or misuse may be **chargeable**.'],
  ['ACCESS', 'The client will provide access for installation, monthly rotation, and routine maintenance at a **time convenient** for the client.'],
  ['CANCELLATION', "Either party may cancel the service by **providing 30 days'** written notice. Upon cancellation, ARTINU will arrange to **remove its frames** from the venue."],
  ['MARKETING & PORTFOLIO', 'ARTINU may photograph the installed display and use such photographs for its **portfolio, website, social media, and other promotional purposes.** Photographer credits will be respected wherever applicable.'],
  ['PHOTOGRAPH COPYRIGHT', 'All photographs remain the **intellectual property** of their **respective photographers**. The client receives the right to display the selected photographs during the subscription period only. **Reproduction, resale, or any other commercial use** of the photographs is **not permitted** without appropriate permission from the respective rights holder.'],
  ['GENERAL TERMS', 'Any changes or additions to these terms must be mutually agreed upon in writing. Both parties agree to work together in good faith to maintain the service and resolve any operational concerns.'],
];

function termsPage(doc: Doc, invoice: BillingInvoice) {
  brandHeader(doc, 'SERVICE TERMS & CONDITIONS');

  const field = (label: string, value: string, y: number) => {
    doc.font('semibold').fontSize(8.5).fillColor(INK).text(label, PAGE.margin, y + 4, { width: 95 });
    doc.font('semibold').fontSize(12).fillColor(INK).text(value, PAGE.margin + 100, y, { width: 190, align: 'center' });
    doc.moveTo(PAGE.margin + 95, y + 17).lineTo(PAGE.margin + 300, y + 17).lineWidth(0.6).strokeColor(MUTED).stroke();
  };
  const top = doc.y + 18;
  field('Client / Venue  :', invoice.billTo.name, top);
  field('Agreement Date :', dmySlash(invoice.invoiceDate), top + 26);

  const columnW = (CONTENT_W - 28) / 2;
  const columns = [PAGE.margin, PAGE.margin + columnW + 28];
  let y = top + 70;
  let column = 0;
  TERMS.forEach(([heading, body], index) => {
    if (index === 5) {
      column = 1;
      y = top + 70;
    }
    const x = columns[column]!;
    doc.font('bold').fontSize(11).fillColor(INK).text(`${String(index + 1).padStart(2, '0')} `, x, y, { continued: true }).fontSize(10).text(heading);
    rich(doc, body, x, doc.y + 1, { width: columnW, align: 'left', size: 8.6, lineGap: 1.2 });
    y = doc.y + 10;
  });

  const acceptY = Math.min(Math.max(doc.y, 560) + 14, 600);
  doc.font('bold').fontSize(10.5).fillColor(INK).text('ACCEPTANCE', PAGE.margin, acceptY);
  doc.font('regular').fontSize(8.2).fillColor(SOFT).text('By signing below, both parties acknowledge that they have read, understood, and agreed to the above Terms & Conditions.', PAGE.margin, doc.y + 2, { width: CONTENT_W });

  const block = (x: number, title: string, name: string, date: string) => {
    let rowY = acceptY + 44;
    doc.font('bold').fontSize(8.5).fillColor(INK).text(title, x, rowY);
    for (const [label, value] of [['Signature', ''], ['Name', name], ['Date', date]] as const) {
      rowY += 36;
      doc.font('regular').fontSize(8).fillColor(SOFT).text(label, x, rowY + 6);
      if (value) doc.font('semibold').fontSize(12).fillColor(INK).text(value, x + 58, rowY, { width: 170 });
      doc.moveTo(x + 55, rowY + 18).lineTo(x + 225, rowY + 18).lineWidth(0.5).strokeColor(LINE).stroke();
    }
  };
  block(PAGE.margin + 40, 'FOR ARTINU', '', '');
  block(PAGE.margin + CONTENT_W / 2 + 20, 'FOR SPACE OWNER', invoice.billTo.contactName || invoice.billTo.name, dmySlash(invoice.invoiceDate));
}

// ── 2. The thank-you letter ─────────────────────────────────────────────────

const LETTER = [
  "A space is not just about how it looks. It is about how it feels, the little things people notice, and the stories they take home with them. By choosing to display the work of an independent photographer, you're adding something personal to your space, a real moment, captured by someone who saw the world a little differently.",
  'Behind every photograph is a person who spent time noticing, creating, and capturing that moment. When you give their work a place on your wall, you\'re helping it reach people who might never have discovered them otherwise. That simple frame can mean a lot to the photographer, a little recognition, a little encouragement, and a reason to keep creating. In a small but meaningful way, your space becomes a place where their work gets to be experienced, not just viewed on a screen.',
  "So, thank you for opening your walls to their stories. Your space gives their work a place to be seen, appreciated, and remembered. Every time someone stops, looks, and connects with a photograph, you've played a small part in helping an independent photographer move one step further. We're genuinely proud to have your space be part of that journey.",
];

function letterPage(doc: Doc, settings: BillingSettings) {
  brandHeader(doc);
  doc.font('bold').fontSize(23).fillColor(INK).text('Your Space. Their Stage.', PAGE.margin, 142);
  doc.font('regular').fontSize(10).fillColor(INK).text('Dear Space Partner,', PAGE.margin, doc.y + 14);
  for (const paragraph of LETTER) {
    doc.font('regular').fontSize(10).fillColor(INK).text(paragraph, PAGE.margin, doc.y + 12, { width: CONTENT_W, align: 'justify', lineGap: 1.5 });
  }
  doc.text('With gratitude,', PAGE.margin, doc.y + 14);
  doc.text(settings.signatoryName, PAGE.margin, doc.y + 12);
  doc.text(settings.signatoryTitle, PAGE.margin, doc.y);

  // The collage fills what is left under the signature, cropped to fit.
  const bottom = PAGE.height - 52;
  const top = Math.max(doc.y + 22, bottom - CONTENT_W * (565 / 1004));
  if (bottom - top > 60) {
    doc.save();
    doc.rect(PAGE.margin, top, CONTENT_W, bottom - top).clip();
    doc.image(COLLAGE, PAGE.margin, top, { cover: [CONTENT_W, bottom - top], align: 'center', valign: 'center' });
    doc.restore();
  }
}

// ── 3. The invoice ──────────────────────────────────────────────────────────

async function invoicePage(doc: Doc, invoice: BillingInvoice, settings: BillingSettings) {
  const right = PAGE.width - PAGE.margin;
  doc.image(WORDMARK, PAGE.margin, 40, { width: 140 });
  doc.font('regular').fontSize(9).fillColor(INK).text('TURN WALLS INTO STORIES', PAGE.margin + 8, 40 + 140 * (145 / 380) + 2);
  doc.font('regular').fontSize(8).fillColor(SOFT).text(settings.cityLine, PAGE.margin, doc.y + 4);
  doc.text([settings.email, settings.website, settings.phone].filter(Boolean).join(' | '), PAGE.margin, doc.y + 1);
  doc.font('regular').fontSize(26).fillColor(INK).text('INVOICE', right - 230, 52, { width: 230, align: 'right', characterSpacing: 7 });

  // Bill to, and the invoice's numbers.
  const blockY = 150;
  doc.font('bold').fontSize(9).fillColor(INK).text('BILL TO:', PAGE.margin, blockY, { characterSpacing: 0.8 });
  const to = invoice.billTo;
  const address = [
    to.name,
    to.addressLine1,
    to.addressLine2,
    [to.city, [to.state, to.pin].filter(Boolean).join(' ')].filter(Boolean).join(', '),
  ].filter(Boolean) as string[];
  address.forEach((line, index) => {
    doc.font(index === 0 ? 'semibold' : 'regular').fontSize(9).fillColor(INK).text(line.toUpperCase(), PAGE.margin, doc.y + (index === 0 ? 3 : 1), { width: 260, characterSpacing: 0.5 });
  });
  const billBottom = doc.y;

  const metaRows: [string, string][] = [
    ['DATE:', dmy(invoice.invoiceDate)],
    ['DUE DATE:', dmy(invoice.dueDate)],
    ...(invoice.installedOn ? ([['FRAME INSTALLED DATE:', dmy(invoice.installedOn)]] as [string, string][]) : []),
  ];
  doc.font('bold').fontSize(9.5).fillColor(INK).text(`INVOICE NO:  ${invoice.number}`, right - 300, blockY, { width: 300, align: 'right', characterSpacing: 0.8 });
  metaRows.forEach(([label, value]) => {
    const y = doc.y + 3;
    doc.font('regular').fontSize(9).fillColor(INK).text(label, right - 300, y, { width: 220, align: 'right', characterSpacing: 0.6 });
    doc.text(value, right - 74, y, { width: 74, align: 'right', characterSpacing: 0.6 });
  });

  // Contact and plan.
  let y = Math.max(billBottom, doc.y) + 26;
  const contact: [string, string | null][] = [
    ['CONTACT PERSON NAME:', to.contactName],
    ['PHONE NUMBER:', to.phone],
    ['EMAIL ADDRESS:', to.email],
    ['SUBSCRIPTION PLAN:', invoice.plan],
  ];
  for (const [label, value] of contact) {
    if (!value) continue;
    doc.font('bold').fontSize(8.5).fillColor(INK).text(label, PAGE.margin, y, { continued: true, characterSpacing: 0.6 });
    doc.font('regular').text(`  ${value.toUpperCase()}`, { characterSpacing: 0.6 });
    y = doc.y + 3;
  }

  // The lines: one row per frame size (at each price), then any other charges.
  // The invoice stays one page however many photographs it covers; which
  // photographs they were is kept on the invoice in the Console.
  const cols = { desc: PAGE.margin + 8, price: PAGE.margin + 318, qty: PAGE.margin + 392, total: right - 8 };
  const header = (top: number) => {
    doc.font('bold').fontSize(9.5).fillColor(INK);
    doc.text('DESCRIPTION', cols.desc, top, { characterSpacing: 1 });
    doc.text('PRICE', cols.price - 20, top, { width: 70, align: 'center', characterSpacing: 1 });
    doc.text('QTY', cols.qty - 10, top, { width: 50, align: 'center', characterSpacing: 1 });
    doc.text('TOTAL', cols.total - 80, top, { width: 80, align: 'right', characterSpacing: 1 });
    doc.moveTo(PAGE.margin, top + 22).lineTo(right, top + 22).lineWidth(0.7).strokeColor(SOFT).stroke();
    return top + 34;
  };
  y = header(Math.max(y + 22, 318));
  const LIMIT = PAGE.height - 70;

  for (const row of invoiceRows(invoice.lines)) {
    doc.font('regular').fontSize(10);
    const descH = doc.heightOfString(row.description, { width: 280 }) + (row.note ? doc.font('regular').fontSize(7.8).heightOfString(row.note, { width: 280 }) + 2 : 0);
    const rowH = Math.max(descH, 14) + 12;
    if (y + rowH > LIMIT) {
      doc.addPage();
      doc.font('regular').fontSize(9).fillColor(MUTED).text(`${invoice.number} - continued`, PAGE.margin, 46);
      y = header(76);
    }
    doc.font('regular').fontSize(10).fillColor(INK).text(row.description, cols.desc, y, { width: 280, characterSpacing: 0.3 });
    if (row.note) doc.font('regular').fontSize(7.8).fillColor(MUTED).text(row.note, cols.desc, doc.y + 1, { width: 280 });
    doc.font('regular').fontSize(10).fillColor(INK).text(rupees(row.unitPrice), cols.price - 20, y, { width: 70, align: 'center' });
    doc.text(String(row.quantity), cols.qty - 10, y, { width: 50, align: 'center' });
    doc.text(rupees(row.amount), cols.total - 90, y, { width: 90, align: 'right' });
    y += rowH;
  }

  // Totals on the right, payment on the left, in one band of about 140pt
  // above the closing lines - a fresh page only when the lines fill this one.
  const BAND = 140;
  const closing = PAGE.height - 125;
  if (Math.max(y + 18, 450) + BAND > closing) {
    doc.addPage();
    y = 70;
  } else {
    y = Math.max(y + 18, 450);
  }
  doc.moveTo(PAGE.margin, y).lineTo(right, y).lineWidth(0.7).strokeColor(SOFT).stroke();
  const bandTop = y + 16;

  let ty = bandTop;
  doc.font('bold').fontSize(10).fillColor(INK).text('SUBTOTAL', right - 250, ty, { width: 130, align: 'right', characterSpacing: 1 });
  doc.text(rupees(invoice.subtotal), right - 112, ty, { width: 104, align: 'right' });
  if (invoice.discount > 0) {
    ty += 20;
    doc.font('regular').fontSize(10).text('DISCOUNT', right - 250, ty, { width: 130, align: 'right', characterSpacing: 1 });
    doc.text(`- ${rupees(invoice.discount)}`, right - 112, ty, { width: 104, align: 'right' });
  }
  ty += 24;
  doc.font('bold').fontSize(11.5).text('TOTAL', right - 250, ty, { width: 130, align: 'right', characterSpacing: 1.2 });
  doc.text(rupees(invoice.total), right - 112, ty, { width: 104, align: 'right' });
  ty += 20;
  doc.font('regular').fontSize(7.5).fillColor(MUTED).text(amountInWords(invoice.total), right - 250, ty, { width: 242, align: 'right' });

  // Payment.
  const px = PAGE.margin + 4;
  // Bank transfer details print only when they are complete.
  const bank =
    settings.bankName && settings.accountNumber && settings.ifsc
      ? { bankName: settings.bankName, accountHolder: settings.accountHolder, accountNumber: settings.accountNumber, ifsc: settings.ifsc }
      : null;
  if (invoice.status === 'paid') {
    doc.font('bold').fontSize(13).fillColor('#1f7a3a').text('PAID', px, bandTop);
    doc.font('regular').fontSize(8.5).fillColor(SOFT).text(`Received on ${dmy(invoice.paidAt)} - thank you.`, px, doc.y + 2);
  } else if ((settings.upiId || bank) && invoice.status === 'unpaid' && invoice.total > 0) {
    doc.font('semibold').fontSize(12).fillColor(INK).text('PAYMENT DETAILS', px, bandTop);
    // Kept clear of the UPI QR, which starts 168pt to the right.
    const detail = (label: string, value: string) =>
      doc.font('regular').fontSize(8).fillColor(INK).text(label, px, doc.y + 1, { width: 160, continued: true }).font('bold').text(value);
    if (settings.upiId) {
      doc.font('regular').fontSize(8).fillColor(INK).text('Please use the scanner for the UPI', px, doc.y + 2, { width: 160 });
      detail('UPI ID: ', settings.upiId);
      if (settings.phone) detail('Mobile number : ', settings.phone);
      const besideQr = doc.y;
      // The UPI ID goes in as written (the settings only accept name@bank): some
      // payment apps refuse a pa= with the @ escaped.
      const upi = `upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.payeeName)}&am=${invoice.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${invoice.number}`)}`;
      const qr = await QRCode.toBuffer(upi, { errorCorrectionLevel: 'M', margin: 1, width: 360 });
      doc.image(qr, px + 168, bandTop - 2, { width: 96 });
      doc.font('regular').fontSize(6).fillColor(MUTED).text(`${settings.upiId} · ${rupees(invoice.total)}`, px + 140, bandTop + 97, { width: 152, align: 'center' });
      // The bank details continue in the column beside the QR, not under it.
      doc.y = besideQr;
    }
    if (bank) {
      const after = settings.upiId ? doc.y + 7 : doc.y + 3;
      doc.font('semibold').fontSize(8.5).fillColor(INK).text('Net banking (NEFT / IMPS / RTGS)', px, after, { width: 160 });
      detail('Bank: ', bank.bankName);
      if (bank.accountHolder) detail('Account holder: ', bank.accountHolder);
      detail('Account number: ', bank.accountNumber);
      detail('IFSC: ', bank.ifsc);
    }
  }
  if (invoice.status === 'cancelled') {
    doc.save().rotate(-28, { origin: [PAGE.width / 2, PAGE.height / 2] });
    doc.font('bold').fontSize(80).fillColor('#c0392b').opacity(0.14).text('CANCELLED', 0, PAGE.height / 2 - 50, { width: PAGE.width, align: 'center' });
    doc.restore();
    doc.opacity(1);
  }

  doc.font('regular').fontSize(8.5).fillColor(INK);
  const thanks = [
    'Thank you for being part of ARTINU.',
    'Your space helps independent photographers share their stories with more people.',
    'Artwork may be refreshed as part of our regular collection rotation.',
    'For any assistance, please feel free to reach out to us.',
  ];
  const thanksY = Math.max(doc.y + 40, PAGE.height - 118);
  thanks.forEach((line, index) => doc.text(line, PAGE.margin + 18, thanksY + index * 11.5, { width: CONTENT_W - 130 }));

  // The soft copy: scanning opens this invoice's PDF on artinu.in.
  const copy = await QRCode.toBuffer(invoiceSoftCopyUrl(invoice.id, settings.website), { errorCorrectionLevel: 'M', margin: 1, width: 240 });
  const qrSize = 54;
  doc.image(copy, right - qrSize - 12, thanksY - 10, { width: qrSize });
  doc.font('regular').fontSize(6.5).fillColor(MUTED).text('Scan for the soft copy', right - qrSize - 42, thanksY - 10 + qrSize + 2, { width: qrSize + 60, align: 'center', lineBreak: false });
}

interface InvoiceRow {
  description: string;
  note: string | null;
  unitPrice: number;
  quantity: number;
  amount: number;
}

const paise = (rupee: number) => Math.round(rupee * 100);

/**
 * The invoice's rows: photographs grouped by frame size and price ("A3 framed
 * photographs" x 3), A3 before A4, then every other charge as entered.
 */
export function invoiceRows(lines: BillingInvoice['lines']): InvoiceRow[] {
  const groups = new Map<string, InvoiceRow & { size: string | null }>();
  const charges: InvoiceRow[] = [];
  for (const line of lines) {
    if (line.kind !== 'photo') {
      charges.push({ description: line.description, note: null, unitPrice: line.unitPrice, quantity: line.quantity, amount: line.amount });
      continue;
    }
    const size = line.frameSize?.trim().toUpperCase() || null;
    const key = `${size ?? ''}|${paise(line.unitPrice)}`;
    const group = groups.get(key);
    if (group) {
      group.quantity += line.quantity;
      group.amount = (paise(group.amount) + paise(line.amount)) / 100;
    } else {
      groups.set(key, {
        size,
        description: size ? `${size} framed photographs` : 'Framed photographs',
        note: null,
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        amount: line.amount,
      });
    }
  }
  const order = (size: string | null) => (size === 'A3' ? 0 : size === 'A4' ? 1 : size ? 2 : 3);
  const photos = [...groups.values()]
    .sort((a, b) => order(a.size) - order(b.size) || (a.size ?? '').localeCompare(b.size ?? '') || b.unitPrice - a.unitPrice)
    .map(({ size: _size, ...row }) => ({ ...row, description: row.quantity === 1 ? row.description.replace('photographs', 'photograph') : row.description }));
  return [...photos, ...charges];
}

// ── The pack ────────────────────────────────────────────────────────────────

export async function renderBillingPdf(invoice: BillingInvoice, settings: BillingSettings): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    autoFirstPage: false,
    info: { Title: `ARTINU invoice ${invoice.number}`, Author: 'ARTINU', Subject: `Invoice for ${invoice.billTo.name}` },
  });
  doc.registerFont('regular', FONT.regular);
  doc.registerFont('medium', FONT.medium);
  doc.registerFont('semibold', FONT.semibold);
  doc.registerFont('bold', FONT.bold);

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // Which page belongs to which part, for the footer.
  const footers: string[] = [];
  const newPage = (label: string) => {
    doc.addPage({ size: 'A4', margin: 0 });
    footers.push(label);
  };

  if (invoice.includeTerms) {
    newPage('ARTINU • Terms & Conditions');
    termsPage(doc, invoice);
  }
  if (invoice.includeLetter) {
    newPage('ARTINU • ACKNOWLEDGEMENT');
    letterPage(doc, settings);
  }
  newPage('ARTINU • INVOICE');
  const before = doc.bufferedPageRange().count;
  await invoicePage(doc, invoice, settings);
  // Continuation pages the invoice added carry the invoice footer too.
  for (let index = before; index < doc.bufferedPageRange().count; index += 1) footers.push('ARTINU • INVOICE');

  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index += 1) {
    doc.switchToPage(range.start + index);
    const y = PAGE.height - 34;
    doc.font('regular').fontSize(7.5).fillColor(INK);
    doc.text(settings.email, PAGE.margin + 18, y, { lineBreak: false });
    doc.text(footers[index] ?? 'ARTINU', 0, y, { width: PAGE.width, align: 'center', lineBreak: false });
    doc.text(`Page ${index + 1} of ${range.count}`, PAGE.width - PAGE.margin - 120, y, { width: 102, align: 'right', lineBreak: false });
  }
  doc.end();
  return done;
}

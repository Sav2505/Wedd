/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { createIplanWorkbook } from './exportIplanGuests';

describe('createIplanWorkbook', () => {
  const template = Uint8Array.from(readFileSync('public/wedding_invitations_template_he-IL.xls')).buffer;

  it('preserves the template headers and replaces the examples with guest data', () => {
    const output = createIplanWorkbook(template, [
      { full_name: 'משפחת כהן', number_of_guests: 3, side: 'כלה', group_name: 'משפחה', phone: '0501234567' },
      { full_name: 'אורח נוסף', number_of_guests: 1, side: null, group_name: null, phone: '0520000000' },
    ]);
    const workbook = XLSX.read(output, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: null });

    expect(workbook.SheetNames).toEqual(['הזמנות']);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toEqual(['הזמנה לכבוד', "מס' אורחים שהוזמנו", 'צד', 'קבוצה', 'סלולרי', 'טלפון רגיל', 'אימייל', 'עיר', 'רחוב', 'מיקוד', 'תא דואר', "צ'ק צפוי"]);
    expect(rows[2]).toEqual(['משפחת כהן', 3, 'כלה', 'משפחה', '0501234567', null, null, null, null, null, null, null]);
    expect(rows[3]).toEqual(['אורח נוסף', 1, '', '', '0520000000', null, null, null, null, null, null, null]);
  });

  it('removes example rows when no guests are confirmed', () => {
    const workbook = XLSX.read(createIplanWorkbook(template, []), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
    expect(rows).toHaveLength(2);
  });
});
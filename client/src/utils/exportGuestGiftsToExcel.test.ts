import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { createGuestGiftsWorkbook } from './exportGuestGiftsToExcel';

const guests = [
    { first_name: 'דנה', last_name: 'כהן', group_name: 'משפחה', number_of_guests: 2, rsvp_status: 'COMING', gift_amount: 500, gift_kind: 'ביט', gift_notes: 'מתנה משותפת', side: 'כלה' },
    { first_name: 'יוסי', last_name: 'לוי', group_name: null, number_of_guests: 1, rsvp_status: 'NOT_COMING', gift_amount: null, gift_kind: null, gift_notes: null, side: 'חתן' },
    { first_name: 'רון', last_name: 'ישראלי', group_name: null, number_of_guests: 3, rsvp_status: 'PENDING', gift_amount: 0, gift_kind: null, gift_notes: null, side: 'שניהם' },
    { first_name: 'אור', last_name: 'שלום', group_name: null, number_of_guests: 1, rsvp_status: 'PENDING', gift_amount: null, gift_kind: null, gift_notes: null, side: null },
] as const;

describe('createGuestGiftsWorkbook', () => {
    it('exports all requested columns and preserves values in the xlsx file', async () => {
        const buffer = await createGuestGiftsWorkbook([...guests], 'all').xlsx.writeBuffer();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const sheet = workbook.getWorksheet('מתנות מהאורחים')!;

        expect(sheet.views[0].rightToLeft).toBe(true);
        expect(sheet.getRow(1).values).toEqual([undefined, 'שם מלא', 'קבוצה', 'מספר אורחים', 'סטטוס הגעה', 'סכום מתנה', 'סוג מתנה', 'הערות']);
        expect(sheet.getRow(2).values).toEqual([undefined, 'דנה כהן', 'משפחה', 2, 'אישר', 500, 'ביט', 'מתנה משותפת']);
        expect(sheet.getCell('G3').value).toBe('');
        expect(sheet.getCell('D3').value).toBe('סירב');
        expect(sheet.getCell('D4').value).toBe('ממתין');
        expect(sheet.getCell('E4').value).toBe(0);
        expect(sheet.rowCount).toBe(5);
    });

    it('includes shared guests when filtering by either side', () => {
        expect(createGuestGiftsWorkbook([...guests], 'כלה').getWorksheet(1)!.getColumn(1).values)
            .toEqual([undefined, 'שם מלא', 'דנה כהן', 'רון ישראלי']);
        expect(createGuestGiftsWorkbook([...guests], 'חתן').getWorksheet(1)!.getColumn(1).values)
            .toEqual([undefined, 'שם מלא', 'יוסי לוי', 'רון ישראלי']);
    });
});
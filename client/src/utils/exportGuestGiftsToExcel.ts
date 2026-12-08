import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { ManagedGuest } from '../types/domain';

export type GiftExportSide = 'all' | 'חתן' | 'כלה';
type GiftExportGuest = Pick<ManagedGuest, 'first_name' | 'last_name' | 'group_name' | 'number_of_guests' | 'rsvp_status' | 'gift_amount' | 'gift_kind' | 'gift_notes' | 'side'>;

export const GIFT_RSVP_LABELS: Record<ManagedGuest['rsvp_status'], string> = {
    PENDING: 'ממתין',
    COMING: 'אישר',
    NOT_COMING: 'סירב',
};

export function createGuestGiftsWorkbook(guests: GiftExportGuest[], side: GiftExportSide) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Wedding App';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('מתנות מהאורחים', { views: [{ rightToLeft: true }] });
    sheet.columns = [
        { header: 'שם מלא', key: 'name', width: 28 },
        { header: 'קבוצה', key: 'group', width: 22 },
        { header: 'מספר אורחים', key: 'guests', width: 16 },
        { header: 'סטטוס הגעה', key: 'status', width: 18 },
        { header: 'סכום מתנה', key: 'amount', width: 18 },
        { header: 'סוג מתנה', key: 'kind', width: 22 },
        { header: 'הערות', key: 'notes', width: 32 },
    ];

    const header = sheet.getRow(1);
    header.height = 26;
    header.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC9A84C' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    guests.filter((guest) => side === 'all' || guest.side === side || guest.side === 'שניהם').forEach((guest) => {
        sheet.addRow({
            name: `${guest.first_name ?? ''} ${guest.last_name ?? ''}`.trim(),
            group: guest.group_name ?? '',
            guests: guest.number_of_guests,
            status: GIFT_RSVP_LABELS[guest.rsvp_status],
            amount: guest.gift_amount ?? null,
            kind: guest.gift_kind ?? '',
            notes: guest.gift_notes ?? '',
        });
    });
    sheet.autoFilter = 'A1:G1';
    sheet.views = [{ rightToLeft: true, state: 'frozen', ySplit: 1 }];
    return workbook;
}

export async function exportGuestGiftsToExcel(guests: GiftExportGuest[], side: GiftExportSide) {
    const buffer = await createGuestGiftsWorkbook(guests, side).xlsx.writeBuffer();
    saveAs(new Blob([buffer]), 'מתנות מהאורחים.xlsx');
}
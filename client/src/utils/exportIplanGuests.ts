import * as XLSX from 'xlsx';

export interface IplanGuest {
  full_name: string;
  number_of_guests: number;
  side: string | null;
  group_name: string | null;
  phone: string;
}

export function createIplanWorkbook(template: ArrayBuffer, guests: IplanGuest[]): ArrayBuffer {
  const workbook = XLSX.read(template, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:L2');

  for (let row = 2; row <= range.e.r; row += 1) {
    for (let column = 0; column <= range.e.c; column += 1) {
      delete sheet[XLSX.utils.encode_cell({ r: row, c: column })];
    }
  }

  XLSX.utils.sheet_add_aoa(sheet, guests.map((guest) => [
    guest.full_name,
    guest.number_of_guests,
    guest.side ?? '',
    guest.group_name ?? '',
    guest.phone,
  ]), { origin: 'A3' });
  sheet['!ref'] = XLSX.utils.encode_range({ s: range.s, e: { r: Math.max(1, guests.length + 1), c: range.e.c } });

  return XLSX.write(workbook, { bookType: 'xls', type: 'array' }) as ArrayBuffer;
}
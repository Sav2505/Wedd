export function normalizeGuestSearch(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('he-IL');
}

export function formatMessageDeliveryDate(value: string): string {
  return new Date(value).toLocaleString('he-IL', {
    timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short',
  });
}
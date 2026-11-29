import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import type { GroupMessageTemplate, GroupScheduleData } from '../services/weddingMessageSchedule.service';

dayjs.extend(utc);
dayjs.extend(timezone);

export const ISRAEL_TIMEZONE = 'Asia/Jerusalem';

export function getGroupScheduleSlots(data: GroupScheduleData, template: GroupMessageTemplate) {
    const grouped = new Map<string, { scheduledAt: string; rows: GroupScheduleData['schedules'] }>();
    data.schedules.forEach((row) => {
        if (row.template_name !== template || !row.scheduled_at || row.status === 'excluded') return;
        const localDateTime = dayjs(row.scheduled_at).tz(ISRAEL_TIMEZONE).format('YYYY-MM-DDTHH:mm');
        const slot = grouped.get(localDateTime) ?? { scheduledAt: row.scheduled_at, rows: [] };
        slot.rows.push(row);
        grouped.set(localDateTime, slot);
    });
    return Array.from(grouped, ([localDateTime, slot]) => ({ localDateTime, ...slot }))
        .sort((first, second) => first.localDateTime.localeCompare(second.localDateTime));
}

export interface WeddingScheduleInput {
    invitation_days_before: number;
    reminder_days_before: number;
    day_before_offset_days: number;
}

export interface WeddingScheduleComputed {
    invitation_send_at: string;
    reminder_send_at: string;
    day_before_send_at: string;
}

function atNoonIsrael(dateIso: string): dayjs.Dayjs {
    return dayjs.tz(`${dateIso}T12:00:00`, ISRAEL_TIMEZONE);
}

function avoidSaturday(date: dayjs.Dayjs): dayjs.Dayjs {
    // dayjs day(): 0 Sunday ... 6 Saturday
    // If computed send date falls on Shabbat (Saturday), move it to Friday noon instead.
    if (date.day() !== 6) {
        return date;
    }

    return date.subtract(1, 'day').hour(12).minute(0).second(0).millisecond(0);
}

export function computeSchedulePreview(
    weddingDateIso: string,
    input: WeddingScheduleInput,
): WeddingScheduleComputed {
    const wedding = atNoonIsrael(weddingDateIso);

    const invitation = avoidSaturday(
        wedding.subtract(input.invitation_days_before, 'day'),
    );

    const reminder = avoidSaturday(
        wedding.subtract(input.reminder_days_before, 'day'),
    );

    let dayBefore = wedding.subtract(input.day_before_offset_days, 'day');
    dayBefore = avoidSaturday(dayBefore);

    return {
        invitation_send_at: invitation.toISOString(),
        reminder_send_at: reminder.toISOString(),
        day_before_send_at: dayBefore.toISOString(),
    };
}

export function formatScheduleDateTime(value: string): string {
    return 'יום ' + dayjs(value)
        .tz(ISRAEL_TIMEZONE)
        .locale('he')
        .format('dddd, DD/MM/YYYY [בשעה] HH:mm');
}

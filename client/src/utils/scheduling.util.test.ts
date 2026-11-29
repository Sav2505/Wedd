import { describe, expect, it } from 'vitest';
import type { GroupScheduleData } from '../services/weddingMessageSchedule.service';
import { getGroupScheduleSlots } from './scheduling.util';

describe('group schedule slots', () => {
    it('reconstructs both saved dates in Israel time and ignores excluded and other templates', () => {
        const row = (id: string, scheduled_at: string | null, overrides: Partial<GroupScheduleData['schedules'][number]> = {}): GroupScheduleData['schedules'][number] => ({
            id, guest_group_id: id, template_name: 'wedding_day_before', scheduled_at,
            status: 'scheduled', status_detail: null, sent_count: 0, skipped_count: 0, problem_count: 0,
            ...overrides,
        });
        const data: GroupScheduleData = {
            enabled: true, disabled_reasons: [], invitation_locked: false, groups: [],
            schedules: [
                row('second', '2026-12-06T10:00:00.000Z'),
                row('first', '2026-12-06T09:00:00.000Z'),
                row('same', '2026-12-06T09:00:00.000Z', { status: 'paused_quota' }),
                row('excluded', null, { status: 'excluded' }),
                row('other', '2026-12-05T09:00:00.000Z', { template_name: 'wedding_reminder' }),
            ],
        };

        expect(getGroupScheduleSlots(data, 'wedding_day_before').map((slot) => ({
            date: slot.localDateTime, groups: slot.rows.map((item) => item.guest_group_id),
        }))).toEqual([
            { date: '2026-12-06T11:00', groups: ['first', 'same'] },
            { date: '2026-12-06T12:00', groups: ['second'] },
        ]);
    });
});
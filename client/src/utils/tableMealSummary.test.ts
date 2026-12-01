import { describe, expect, it } from 'vitest';
import { getTableMealSummary } from './tableMealSummary';
import type { TableMealGuest } from './tableMealSummary';

describe('getTableMealSummary', () => {
    it('sums the seated guests meals and includes only nonempty notes', () => {
        const guests: TableMealGuest[] = [
            { regular_count: 1, vegetarian_count: 1, vegan_count: 1, dish_notes: ' ללא אגוזים ' },
            { regular_count: 2, vegetarian_count: 0, vegan_count: 0, dish_notes: 'ללא גלוטן' },
            { regular_count: 1, vegetarian_count: 0, vegan_count: 0, dish_notes: '  ' },
        ];
        expect(getTableMealSummary(guests)).toEqual({
            regular: 4, vegetarian: 1, vegan: 1, notes: ['ללא אגוזים', 'ללא גלוטן'],
        });
    });

    it('returns zero totals and no notes for an empty table', () => {
        expect(getTableMealSummary([])).toEqual({ regular: 0, vegetarian: 0, vegan: 0, notes: [] });
    });
});
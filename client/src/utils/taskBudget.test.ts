import { describe, expect, it } from 'vitest';
import { getTaskBudgetTotal, hasActualVenueAttendance } from './taskBudget';

const estimatedVenue = {
  category: 'venue',
  total_amount: 30000,
  price_per_plate: 100,
  actual_guest_count: null,
  actual_child_count: null,
  price_per_child: 50,
};

describe('task venue budget', () => {
  it('keeps the estimate until actual attendance is entered', () => {
    expect(getTaskBudgetTotal(estimatedVenue)).toBe(30000);
    expect(hasActualVenueAttendance(estimatedVenue)).toBe(false);
  });

  it('calculates the final total from actual adults and children', () => {
    expect(getTaskBudgetTotal({
      ...estimatedVenue,
      actual_guest_count: 300,
      actual_child_count: 5,
    })).toBe(30250);
    expect(hasActualVenueAttendance({
      ...estimatedVenue,
      actual_guest_count: 300,
      actual_child_count: 5,
    })).toBe(true);
  });
});
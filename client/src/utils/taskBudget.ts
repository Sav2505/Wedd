export interface TaskBudgetInput {
  category: string;
  total_amount: number;
  price_per_plate: number | null;
  actual_guest_count: number | null;
  actual_child_count: number | null;
  price_per_child: number | null;
}

export function getTaskBudgetTotal(task: TaskBudgetInput): number {
  if (hasActualVenueAttendance(task)) {
    return Number(task.actual_guest_count) * Number(task.price_per_plate ?? 0)
      + Number(task.actual_child_count) * Number(task.price_per_child ?? 0);
  }

  return Number(task.total_amount);
}

export function hasActualVenueAttendance(task: TaskBudgetInput): boolean {
  return task.category === 'venue'
    && task.actual_guest_count != null
    && task.actual_child_count != null
    && (Number(task.actual_child_count) === 0 || task.price_per_child != null);
}
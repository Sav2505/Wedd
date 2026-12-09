import { Request, Response, NextFunction } from 'express';
import * as tasksService from '../services/tasks.service';
import { TaskCategory, TaskStatus } from '../types';

type CoupleRequest = Request & { coupleId: string };

const VALID_CATEGORIES: TaskCategory[] = [
  'venue', 'photographer', 'dj', 'dress', 'suit', 'rings',
  'decorations', 'invitations', 'transportation', 'makeup',
  'hair', 'rabbi', 'flowers', 'food', 'alcohol', 'gifts',
  'design', 'side_event', 'hotel', 'attire', 'lighting', 'other',
];

const VALID_STATUSES: TaskStatus[] = [
  'not_started', 'in_progress', 'waiting', 'completed', 'cancelled',
];

export async function getTasks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const weddingId = Number(req.query.wedding_id);
    const tasks = await tasksService.listTasks(weddingId ?? -1);
    res.json({ success: true, data: tasks });
  } catch (err) { next(err); }
}

export async function getTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const task = await tasksService.getTaskById(req.params.id);
    if (!task) { res.status(404).json({ success: false, message: 'משימה לא נמצאה' }); return; }
    res.json({ success: true, data: task });
  } catch (err) { next(err); }
}

export async function createTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const coupleId = (req as CoupleRequest).coupleId;
    const body = req.body as Record<string, unknown>;

    const task_name = (body.task_name as string | undefined)?.trim();
    if (!task_name) { res.status(400).json({ success: false, message: 'שם המשימה הוא שדה חובה' }); return; }

    const category = (body.category as TaskCategory | undefined) ?? 'other';
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ success: false, message: 'קטגוריה לא חוקית' }); return;
    }

    const wedding_id = body.wedding_id as number;
    if (wedding_id !== undefined && wedding_id <= 0) {
      res.status(400).json({ success: false, message: 'wedding_id לא חוקי' }); return;
    }

    const status = (body.status as TaskStatus | undefined) ?? 'not_started';
    if (!VALID_STATUSES.includes(status)) {
      res.status(400).json({ success: false, message: 'סטטוס לא חוקי' }); return;
    }

    const deposit = Number(body.deposit ?? 0);
    const paid_amount = Number(body.paid_amount ?? 0);
    const total_amount = Number(body.total_amount ?? 0);
    const actual_guest_count = body.actual_guest_count == null ? null : Number(body.actual_guest_count);
    const actual_child_count = body.actual_child_count == null ? null : Number(body.actual_child_count);
    const price_per_child = body.price_per_child == null ? null : Number(body.price_per_child);

    if ((actual_guest_count !== null && (!Number.isInteger(actual_guest_count) || actual_guest_count < 0)) ||
      (actual_child_count !== null && (!Number.isInteger(actual_child_count) || actual_child_count < 0)) ||
      (price_per_child !== null && (!Number.isFinite(price_per_child) || price_per_child < 0)) ||
      (actual_child_count !== null && actual_child_count > 0 && price_per_child === null)) {
      res.status(400).json({ success: false, message: 'נתוני הגעה ומחיר לילד אינם תקינים' }); return;
    }

    if (deposit < 0 || paid_amount < 0 || total_amount < 0) {
      res.status(400).json({ success: false, message: 'סכומים לא יכולים להיות שליליים' }); return;
    }
    if (paid_amount > total_amount) {
      res.status(400).json({ success: false, message: 'סכום ששולם לא יכול לעלות על הסכום הכולל' }); return;
    }
    if (deposit > total_amount) {
      res.status(400).json({ success: false, message: 'מקדמה לא יכולה לעלות על הסכום הכולל' }); return;
    }

    const task = await tasksService.createTask({
      wedding_id,
      task_name,
      supplier_name: (body.supplier_name as string | undefined)?.trim() || null,
      category,
      status,
      deposit,
      paid_amount,
      total_amount,
      price_per_plate: body.price_per_plate != null ? Number(body.price_per_plate) : null,
      min_commitment: body.min_commitment != null ? Number(body.min_commitment) : null,
      actual_guest_count,
      actual_child_count,
      price_per_child,
      due_date: (body.due_date as string | undefined) || null,
      phone: (body.phone as string | undefined)?.trim() || null,
      website: (body.website as string | undefined)?.trim() || null,
      notes: (body.notes as string | undefined)?.trim() || null,
    }, coupleId);

    res.status(201).json({ success: true, data: task });
  } catch (err) { next(err); }
}

export async function updateTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as Record<string, unknown>;

    if ('category' in body) {
      const category = body.category as TaskCategory;
      if (!VALID_CATEGORIES.includes(category)) {
        res.status(400).json({ success: false, message: 'קטגוריה לא חוקית' }); return;
      }
    }

    if ('status' in body) {
      const status = body.status as TaskStatus;
      if (!VALID_STATUSES.includes(status)) {
        res.status(400).json({ success: false, message: 'סטטוס לא חוקי' }); return;
      }
    }

    const deposit = body.deposit !== undefined ? Number(body.deposit) : undefined;
    const paid_amount = body.paid_amount !== undefined ? Number(body.paid_amount) : undefined;
    const total_amount = body.total_amount !== undefined ? Number(body.total_amount) : undefined;
    const actual_guest_count = body.actual_guest_count === undefined || body.actual_guest_count === null
      ? body.actual_guest_count as null | undefined
      : Number(body.actual_guest_count);
    const actual_child_count = body.actual_child_count === undefined || body.actual_child_count === null
      ? body.actual_child_count as null | undefined
      : Number(body.actual_child_count);
    const price_per_child = body.price_per_child === undefined || body.price_per_child === null
      ? body.price_per_child as null | undefined
      : Number(body.price_per_child);

    if ((typeof actual_guest_count === 'number' && (!Number.isInteger(actual_guest_count) || actual_guest_count < 0)) ||
      (typeof actual_child_count === 'number' && (!Number.isInteger(actual_child_count) || actual_child_count < 0)) ||
      (typeof price_per_child === 'number' && (!Number.isFinite(price_per_child) || price_per_child < 0)) ||
      (typeof actual_child_count === 'number' && actual_child_count > 0 && price_per_child === null)) {
      res.status(400).json({ success: false, message: 'נתוני הגעה ומחיר לילד אינם תקינים' }); return;
    }

    if ((deposit !== undefined && deposit < 0) ||
      (paid_amount !== undefined && paid_amount < 0) ||
      (total_amount !== undefined && total_amount < 0)) {
      res.status(400).json({ success: false, message: 'סכומים לא יכולים להיות שליליים' }); return;
    }

    const task = await tasksService.updateTask(req.params.id, {
      ...(body.task_name !== undefined && { task_name: (body.task_name as string).trim() }),
      ...(body.supplier_name !== undefined && { supplier_name: (body.supplier_name as string)?.trim() || null }),
      ...(body.category !== undefined && { category: body.category as TaskCategory }),
      ...(body.status !== undefined && { status: body.status as TaskStatus }),
      ...(deposit !== undefined && { deposit }),
      ...(paid_amount !== undefined && { paid_amount }),
      ...(total_amount !== undefined && { total_amount }),
      ...(body.price_per_plate !== undefined && { price_per_plate: body.price_per_plate != null ? Number(body.price_per_plate) : null }),
      ...(body.min_commitment !== undefined && { min_commitment: body.min_commitment != null ? Number(body.min_commitment) : null }),
      ...(body.actual_guest_count !== undefined && { actual_guest_count }),
      ...(body.actual_child_count !== undefined && { actual_child_count }),
      ...(body.price_per_child !== undefined && { price_per_child }),
      ...(body.due_date !== undefined && { due_date: (body.due_date as string) || null }),
      ...(body.phone !== undefined && { phone: (body.phone as string)?.trim() || null }),
      ...(body.website !== undefined && { website: (body.website as string)?.trim() || null }),
      ...(body.notes !== undefined && { notes: (body.notes as string)?.trim() || null }),
    });

    if (!task) { res.status(404).json({ success: false, message: 'משימה לא נמצאה' }); return; }
    res.json({ success: true, data: task });
  } catch (err) { next(err); }
}

export async function deleteTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deleted = await tasksService.deleteTask(req.params.id);
    if (!deleted) { res.status(404).json({ success: false, message: 'משימה לא נמצאה' }); return; }
    res.json({ success: true });
  } catch (err) { next(err); }
}

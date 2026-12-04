import { Request, Response, NextFunction } from 'express';
import * as tablesService from '../services/tables.service';
import { createError } from '../middleware/errorHandler';

export async function getTables(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const weddingId = Number(req.query.weddingId);

    if (!weddingId) {
      res.status(400).json({
        success: false,
        message: 'חסר weddingId',
      });
      return;
    }

    const tables = await tablesService.getAllTables(weddingId);

    res.json({
      success: true,
      data: tables,
    });
  } catch (err) {
    next(err);
  }
}

export async function createTable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { wedding_id, table_number, label, capacity, pos_x, pos_y, shape, orientation } = req.body as {
      table_number: number; label?: string; capacity?: number; pos_x?: number; pos_y?: number;
      shape?: 'round' | 'square' | 'rect' | 'joined'; orientation?: 'h' | 'v'; wedding_id: number;
    };
    if (!table_number || isNaN(Number(table_number))) {
      return next(createError('מספר שולחן הוא שדה חובה', 400));
    }
    const safeShape: 'round' | 'square' | 'rect' | 'joined' =
      shape === 'square' ? 'square' : shape === 'rect' ? 'rect' : shape === 'joined' ? 'joined' : 'round';
    const safeOrientation: 'h' | 'v' | null =
      safeShape === 'rect' ? (orientation === 'v' ? 'v' : 'h') : null;
    const table = await tablesService.createTable(
      Number(table_number),
      label ?? null,
      Number(capacity ?? (safeShape === 'joined' ? 18 : 10)),
      Number(pos_x ?? 50),
      Number(pos_y ?? 50),
      safeShape,
      safeOrientation,
      wedding_id,
    );
    res.status(201).json({ success: true, data: table });
  } catch (err) { next(err); }
}

export async function updateTable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const updated = await tablesService.updateTable(id, req.body as Parameters<typeof tablesService.updateTable>[1]);
    res.json({ success: true, data: updated });
  } catch (err) { next(err); }
}

export async function deleteTable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await tablesService.deleteTable(req.params.id);
    res.json({ success: true, message: 'השולחן נמחק' });
  } catch (err) { next(err); }
}

export async function assignGuest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { guestId } = req.body as { guestId: string };
    if (!guestId) return next(createError('guestId הוא שדה חובה', 400));
    // Get table_number from id
    const tables = await tablesService.getAllTablesAll();
    const table = tables.find(t => t.id === id);
    if (!table) return next(createError('שולחן לא נמצא', 404));
    await tablesService.assignGuest(guestId, table.table_number);
    res.json({ success: true, message: 'האורח הוסב לשולחן' });
  } catch (err) { next(err); }
}

export async function unassignGuest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { guestId } = req.params;
    await tablesService.unassignGuest(guestId);
    res.json({ success: true, message: 'האורח הוסר מהשולחן' });
  } catch (err) { next(err); }
}

export async function getUnassigned(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const wedding_id = Number(req.query.wedding_id);

    if (!wedding_id) {
      return next(createError('wedding_id is required', 400));
    }

    const guests = await tablesService.getUnassignedGuests(wedding_id);

    res.json({ success: true, data: guests });
  } catch (err) {
    next(err);
  }
}

export async function getTableMeals(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const coupleId = (req as Request & { coupleId: string }).coupleId;
    const meals = await tablesService.getCoupleTableMeals(coupleId, req.params.id);
    res.json({ success: true, data: meals });
  } catch (err) {
    next(err);
  }
}

export async function swapTables(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const coupleId = (req as Request & { coupleId: string }).coupleId;
    const { targetTableId } = req.body as { targetTableId?: unknown };
    if (typeof targetTableId !== 'string' || !targetTableId) {
      return next(createError('יש לבחור שולחן להחלפה', 400));
    }
    await tablesService.swapTables(coupleId, req.params.id, targetTableId);
    res.json({ success: true });
  } catch (err) { next(err); }
}
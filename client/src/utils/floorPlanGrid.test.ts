import { describe, expect, it } from 'vitest';
import { findFloorPlanElementPosition, floorPlanDisplayX, floorPlanDisplayY, floorPlanMinX, snapToFloorPlanGrid } from './floorPlanGrid';

describe('floor plan grid snapping', () => {
    it('snaps positions to the nearest grid line', () => {
        expect(snapToFloorPlanGrid(42.4, 0, 100)).toBe(40);
        expect(snapToFloorPlanGrid(42.6, 0, 100)).toBe(45);
    });

    it('keeps snapped positions inside the drag boundaries', () => {
        expect(snapToFloorPlanGrid(-10, -2, 88)).toBe(0);
        expect(snapToFloorPlanGrid(100, -2, 88)).toBe(85);
        expect(snapToFloorPlanGrid(13, 14, 87)).toBe(15);
        expect(snapToFloorPlanGrid(89, 14, 87)).toBe(85);
    });

    it('adds a usable grid position on the left and bottom without changing saved coordinates', () => {
        expect(snapToFloorPlanGrid(-20, -7, 88)).toBe(-5);
        expect(snapToFloorPlanGrid(100, 14, 92)).toBe(90);
        expect(floorPlanDisplayX(-5)).toBeGreaterThan(0);
        expect(floorPlanDisplayX(0) - floorPlanDisplayX(-5)).toBeCloseTo(500 / 115);
        expect(floorPlanDisplayY(90) - floorPlanDisplayY(85)).toBeCloseTo(500 / 105);
    });

    it('allows tables to reach the expanded left edge with and without snapping', () => {
        const minimum = floorPlanMinX(-2, 0);
        expect(minimum).toBe(-13);
        expect(floorPlanDisplayX(minimum)).toBeCloseTo(200 / 115);
        expect(snapToFloorPlanGrid(-100, minimum, 88)).toBe(-10);
        expect(snapToFloorPlanGrid(-100, floorPlanMinX(1, 0), 77)).toBe(-15);
    });

    it('places new elements away from existing tables and elements', () => {
        expect(findFloorPlanElementPosition([])).toEqual({ pos_x: 50, pos_y: 50 });
        const position = findFloorPlanElementPosition([{ pos_x: 50, pos_y: 50 }, { pos_x: 5, pos_y: 20 }]);
        expect(Math.hypot(position.pos_x - 50, position.pos_y - 50)).toBeGreaterThan(10);
        expect(Math.hypot(position.pos_x - 5, position.pos_y - 20)).toBeGreaterThan(10);
    });
});
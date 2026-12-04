export const FLOOR_PLAN_GRID_STEP = 5;
export const FLOOR_PLAN_LEFT_PADDING = 15;
export const FLOOR_PLAN_BOTTOM_PADDING = 5;

export function floorPlanMinX(deltaStartX: number, scaleBias: number): number {
    return -FLOOR_PLAN_LEFT_PADDING - deltaStartX - scaleBias;
}

export function floorPlanDisplayX(position: number): number {
    return (position + FLOOR_PLAN_LEFT_PADDING) / (100 + FLOOR_PLAN_LEFT_PADDING) * 100;
}

export function floorPlanDisplayY(position: number): number {
    return position / (100 + FLOOR_PLAN_BOTTOM_PADDING) * 100;
}

export function snapToFloorPlanGrid(position: number, min: number, max: number): number {
    const minGridPosition = Math.ceil(min / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP;
    const maxGridPosition = Math.floor(max / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP;
    return Math.max(minGridPosition, Math.min(maxGridPosition, Math.round(position / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP)) || 0;
}
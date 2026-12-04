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

export function findFloorPlanElementPosition(occupied: Array<{ pos_x: number; pos_y: number }>): { pos_x: number; pos_y: number } {
    if (occupied.length === 0) return { pos_x: 50, pos_y: 50 };
    let best = { pos_x: 50, pos_y: 50 };
    let bestScore = -Infinity;
    for (let x = 5; x <= 85; x += 10) {
        for (let y = 20; y <= 80; y += 10) {
            const nearest = Math.min(...occupied.map(item => (x - item.pos_x) ** 2 + (y - item.pos_y) ** 2));
            const score = nearest - 0.15 * ((x - 50) ** 2 + (y - 50) ** 2);
            if (score > bestScore) {
                best = { pos_x: x, pos_y: y };
                bestScore = score;
            }
        }
    }
    return best;
}

export function snapToFloorPlanGrid(position: number, min: number, max: number): number {
    const minGridPosition = Math.ceil(min / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP;
    const maxGridPosition = Math.floor(max / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP;
    return Math.max(minGridPosition, Math.min(maxGridPosition, Math.round(position / FLOOR_PLAN_GRID_STEP) * FLOOR_PLAN_GRID_STEP)) || 0;
}
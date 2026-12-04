import React, { useRef } from 'react';
import { Box, Typography } from '@mui/material';
import { FloorPlanElement, WeddingTableWithGuests } from '../types/domain';
import { getEffectivePartySize } from '../utils/effectiveAttendance';
import {
  FLOOR_PLAN_BOTTOM_PADDING, FLOOR_PLAN_GRID_STEP, FLOOR_PLAN_LEFT_PADDING,
  floorPlanDisplayX, floorPlanDisplayY, floorPlanMinX, snapToFloorPlanGrid,
} from '../utils/floorPlanGrid';

// ─── Types ───────────────────────────────────────────────────

const TABLE_WIDTH = '38px';
const TABLE_RECT_WIDTH = '78px';
const TABLE_RECT_HEIGHT = '30px';
const TABLE_JOINED_WIDTH = '38px';
const TABLE_JOINED_HEIGHT = '72px';

export interface FloorPlanCanvasProps {
  tables: WeddingTableWithGuests[];
  elements?: FloorPlanElement[];
  elementsLocked?: boolean;
  onSelectElement?: (id: string) => void;
  onElementDragEnd?: (id: string, posX: number, posY: number) => void;
  /** Table number of the logged-in guest (null = editor / no highlight) */
  ownTableNumber?: number | null;
  /** Label shown at the top stage area (default: חופה) */
  stageLabel?: string;
  /** Entrance marker location on the hall frame */
  entrancePosition?: 'right' | 'bottom' | 'left';
  /** Currently selected table id in editor mode */
  selectedId?: string | null;
  /** Table id temporarily highlighted by the seated guest search */
  highlightedTableId?: string | null;
  /** Whether tables are draggable (couple editor) */
  editable?: boolean;
  showGrid?: boolean;
  onSelectTable?: (id: string) => void;
  /** Fired once when drag ends with final percentage position */
  onDragEnd?: (id: string, posX: number, posY: number) => void;
  /** Table ids containing at least one guest who declined (couple editor only) */
  warningTableIds?: Set<string>;
  /** World density control: lower values shrink table footprint (0.5 - 1.3). */
  tableScaleFactor?: number;
}

// ─── Helpers ─────────────────────────────────────────────────

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ─── Component ───────────────────────────────────────────────

export default function FloorPlanCanvas({
  tables,
  elements = [],
  elementsLocked = false,
  onSelectElement,
  onElementDragEnd,
  ownTableNumber = null,
  stageLabel = 'חופה',
  entrancePosition = 'bottom',
  selectedId = null,
  highlightedTableId = null,
  editable = false,
  showGrid = false,
  onSelectTable,
  onDragEnd,
  warningTableIds,
  tableScaleFactor = 1,
}: FloorPlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tableScale = clamp(tableScaleFactor, 0.5, 1.3);
  const hoverScale = Math.min(1.5, tableScale * 1.1);

  // Set to true during a drag so onClick doesn't also fire onSelectTable
  const didDragRef = useRef(false);

  // ── Drag: all pointer tracking uses native window listeners.
  //    React synthetic onPointerMove/Up on individual elements are unreliable
  //    when pointer capture is active in some Chromium builds. ──────────────

  function handlePointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    table: WeddingTableWithGuests,
  ) {
    if (!editable) return;
    e.preventDefault();

    const el = e.currentTarget as HTMLDivElement;
    const startCx = e.clientX;
    const startCy = e.clientY;
    const startPosX = Number.isFinite(Number(table.pos_x)) ? Number(table.pos_x) : 50;
    const startPosY = Number.isFinite(Number(table.pos_y)) ? Number(table.pos_y) : 50;
    let latestX = startPosX;
    let latestY = startPosY;
    let hasMoved = false;
    didDragRef.current = false;

    // Capture so browser won't fire scroll/pan on touch
    el.setPointerCapture(e.pointerId);

    const onMove = (me: PointerEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dx = ((me.clientX - startCx) / rect.width) * (100 + FLOOR_PLAN_LEFT_PADDING);
      const dy = ((me.clientY - startCy) / rect.height) * (100 + FLOOR_PLAN_BOTTOM_PADDING);
      const deltaStartX = table.shape === 'rect' ? table.orientation === 'v' ? 1 : -3 : -2;
      const deltaEndX = table.shape === 'rect' ? table.orientation === 'v' ? -8 : 5 : 3;
      const scaleBias = (1 - tableScale) * 6;
      const verticalBias = scaleBias * 0.65;
      const minX = floorPlanMinX(deltaStartX, scaleBias);
      const maxX = 85 + deltaEndX + scaleBias;
      const minY = clamp(14 - verticalBias, 8, 20);
      const maxY = clamp(87 + verticalBias, 78, 92) + FLOOR_PLAN_GRID_STEP;

      if (Math.abs(dx) > 0.8 || Math.abs(dy) > 0.8) {
        hasMoved = true;
        didDragRef.current = true;
      }

      if (!hasMoved) return;

      if (showGrid) {
        latestX = snapToFloorPlanGrid(startPosX + dx, minX, maxX);
        latestY = snapToFloorPlanGrid(startPosY + dy, minY, maxY);
      } else {
        latestX = clamp(startPosX + dx, minX, maxX);
        latestY = clamp(startPosY + dy, minY, maxY);
      }

      el.style.left = `${floorPlanDisplayX(latestX)}%`;
      el.style.top = `${floorPlanDisplayY(latestY)}%`;
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onUp = () => {
      cleanup();

      if (hasMoved && Number.isFinite(latestX) && Number.isFinite(latestY)) {
        onDragEnd?.(table.id, latestX, latestY);
      }
    };

    const onCancel = () => {
      cleanup();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  function handleElementPointerDown(e: React.PointerEvent<HTMLDivElement>, element: FloorPlanElement) {
    if (!editable || elementsLocked) return;
    e.preventDefault();
    const target = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    let latestX = element.pos_x;
    let latestY = element.pos_y;
    let moved = false;
    didDragRef.current = false;
    target.setPointerCapture(e.pointerId);

    const onMove = (event: PointerEvent) => {
      if (!containerRef.current) return;
      const bounds = containerRef.current.getBoundingClientRect();
      const dx = (event.clientX - startX) / bounds.width * (100 + FLOOR_PLAN_LEFT_PADDING);
      const dy = (event.clientY - startY) / bounds.height * (100 + FLOOR_PLAN_BOTTOM_PADDING);
      if (Math.abs(dx) > 0.8 || Math.abs(dy) > 0.8) {
        moved = true;
        didDragRef.current = true;
      }
      if (!moved) return;
      latestX = showGrid ? snapToFloorPlanGrid(element.pos_x + dx, -10, 95) : clamp(element.pos_x + dx, -10, 95);
      latestY = showGrid ? snapToFloorPlanGrid(element.pos_y + dy, 5, 100) : clamp(element.pos_y + dy, 5, 100);
      target.style.left = `${floorPlanDisplayX(latestX)}%`;
      target.style.top = `${floorPlanDisplayY(latestY)}%`;
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onUp = () => {
      cleanup();
      if (moved) {
        target.style.left = `${floorPlanDisplayX(element.pos_x)}%`;
        target.style.top = `${floorPlanDisplayY(element.pos_y)}%`;
        onElementDragEnd?.(element.id, latestX, latestY);
      }
    };
    const onCancel = () => {
      cleanup();
      target.style.left = `${floorPlanDisplayX(element.pos_x)}%`;
      target.style.top = `${floorPlanDisplayY(element.pos_y)}%`;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  // ── Render ───────────────────────────────────────────────────

  const topLabel = stageLabel.trim() || 'חופה';
  const entranceLabel =
    entrancePosition === 'right'
      ? 'כניסה ←'
      : entrancePosition === 'left'
        ? 'כניסה →'
        : 'כניסה ↓';

  const entranceContainerSx =
    entrancePosition === 'right'
      ? { right: 6, top: '50%', transform: 'translateY(-50%)' }
      : entrancePosition === 'left'
        ? { left: 6, top: '50%', transform: 'translateY(-50%)' }
        : { bottom: 5, left: 0, right: 0, width: 'fit-content', margin: 'auto' };

  const entranceLineSx =
    entrancePosition === 'bottom'
      ? {
        width: 36,
        height: '1.5px',
        background: 'linear-gradient(90deg, transparent, rgba(201,168,76,0.5), transparent)',
      }
      : {
        width: '1.5px',
        height: 30,
        background: 'linear-gradient(to bottom, transparent, rgba(201,168,76,0.5), transparent)',
      };

  return (
    <Box
      ref={containerRef}
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: `8 / ${7 * (100 + FLOOR_PLAN_BOTTOM_PADDING) / 100}`,
        borderRadius: 1.5,
        overflow: 'hidden',
        background: 'linear-gradient(145deg, #FDFAF3 0%, #F9EDD8 55%, #F3E4C6 100%)',
        border: '2px solid rgba(201,168,76,0.35)',
        boxShadow: 'inset 0 0 60px rgba(201,168,76,0.07), 0 4px 24px rgba(0,0,0,0.08)',
        userSelect: 'none',
        direction: 'ltr',
      }}
    >
      {/* Subtle geometric floor tile */}
      <Box sx={{
        position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.04,
        backgroundImage: [
          'repeating-linear-gradient(45deg, #C9A84C 0, #C9A84C 1px, transparent 0, transparent 50%)',
          'repeating-linear-gradient(-45deg, #C9A84C 0, #C9A84C 1px, transparent 0, transparent 50%)',
        ].join(', '),
        backgroundSize: '24px 24px',
      }} />

      {editable && showGrid && (
        <Box sx={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'linear-gradient(to right, rgba(154,120,51,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(154,120,51,0.25) 1px, transparent 1px)',
          backgroundSize: `${FLOOR_PLAN_GRID_STEP / (100 + FLOOR_PLAN_LEFT_PADDING) * 100}% ${FLOOR_PLAN_GRID_STEP / (100 + FLOOR_PLAN_BOTTOM_PADDING) * 100}%`,
        }} />
      )}

      {/* ── Stage / חופה ── */}
      <Box sx={{
        position: 'absolute', top: 0, left: 0, right: 0, margin: 'auto',
        width: `${26 / (100 + FLOOR_PLAN_LEFT_PADDING) * 100}%`, py: 0.8,
        background: 'linear-gradient(160deg, rgba(201,168,76,0.22), rgba(224,201,122,0.10))',
        border: '1.5px solid rgba(201,168,76,0.45)', borderTop: 'none',
        borderRadius: '0 0 12px 12px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        pointerEvents: 'none',
      }}>
        <Typography sx={{
          fontSize: 'clamp(0.52rem, 1.5vw, 0.68rem)',
          color: '#9A7833', fontWeight: 700, letterSpacing: 1,
        }}>
          {topLabel}
        </Typography>
      </Box>

      {/* ── Entrance / כניסה ── */}
      <Box sx={{
        position: 'absolute',
        ...entranceContainerSx,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.3,
        pointerEvents: 'none',
      }}>
        <Box sx={entranceLineSx} />
        <Typography sx={{
          fontSize: 'clamp(0.48rem, 1.3vw, 0.6rem)',
          color: 'rgba(154,120,51,0.55)', fontWeight: 700, letterSpacing: 1.5,
        }}>
          {entranceLabel}
        </Typography>
      </Box>

      {/* Ambient vertical dividers */}
      {[22, 78].map(x => (
        <Box key={x} sx={{
          position: 'absolute', top: 0, bottom: 0, left: `${floorPlanDisplayX(x)}%`, width: '1px',
          background: 'linear-gradient(to bottom, transparent 5%, rgba(201,168,76,0.08) 30%, rgba(201,168,76,0.08) 70%, transparent 95%)',
          pointerEvents: 'none',
        }} />
      ))}

      {/* ── Tables ── */}
      {elements.map(element => (
        <Box
          key={element.id}
          role={editable ? 'button' : undefined}
          tabIndex={editable ? 0 : undefined}
          aria-label={editable ? `עריכת ${element.name}` : undefined}
          onPointerDown={event => handleElementPointerDown(event, element)}
          onClick={() => { if (editable && !elementsLocked && !didDragRef.current) onSelectElement?.(element.id); }}
          onKeyDown={event => {
            if (editable && !elementsLocked && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              onSelectElement?.(element.id);
            }
          }}
          style={{ left: `${floorPlanDisplayX(element.pos_x)}%`, top: `${floorPlanDisplayY(element.pos_y)}%`, transform: `translate(-50%, -50%) rotate(${element.angle}deg)` }}
          sx={{
            position: 'absolute', width: element.shape === 'square' ? '10%' : '18%',
            minWidth: element.shape === 'square' ? Math.max(45, Math.ceil(Math.sqrt(element.name.length) * 11)) : Math.max(75, element.name.length * 3),
            height: element.shape === 'square' ? 'auto' : '8%',
            minHeight: element.shape === 'square' ? undefined : 38,
            aspectRatio: element.shape === 'square' ? '1 / 1' : undefined,
            background: 'rgba(255,255,255,0.65)', border: '1.5px dashed rgba(78,91,88,0.7)',
            borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            p: 0.5, zIndex: 1, touchAction: 'none',
            cursor: editable && !elementsLocked ? 'grab' : 'default',
            pointerEvents: editable ? 'auto' : 'none',
          }}
        >
          <Typography sx={{ color: '#33443f', fontSize: element.name.length > 20 ? '0.6rem' : '0.72rem', fontWeight: 700, textAlign: 'center', lineHeight: 1.15, overflowWrap: 'anywhere', maxHeight: '100%', overflow: 'hidden' }}>
            {element.name}
          </Typography>
        </Box>
      ))}
      {tables.map(table => {
        const isOwn = table.table_number === ownTableNumber;
        const isSelected = table.id === selectedId;
        const isLookupHighlighted = table.id === highlightedTableId;
        const isWarning = warningTableIds?.has(table.id) ?? false;
        const safeLeft = Number.isFinite(Number(table.pos_x)) ? Number(table.pos_x) : 50;
        const safeTop = Number.isFinite(Number(table.pos_y)) ? Number(table.pos_y) : 50;
        const isRect = table.shape === 'rect';
        const isJoined = table.shape === 'joined';
        const isPortrait = isRect && table.orientation === 'v';

        return (
          <Box
            key={table.id}
            id={`floor-table-${table.id}`}
            title={table.label?.trim() || `שולחן ${table.table_number}`}
            onPointerDown={(e) => handlePointerDown(e, table)}
            onClick={() => { if (!didDragRef.current) onSelectTable?.(table.id); }}
            style={{ left: `${floorPlanDisplayX(safeLeft)}%`, top: `${floorPlanDisplayY(safeTop)}%` }}
            sx={{
              position: 'absolute',
              transform: `translate(-50%, -50%) scale(${tableScale})`,
              width: isRect ? (isPortrait ? `max(12%, ${TABLE_RECT_WIDTH})` : '5%') : isJoined ? `max(7%, ${TABLE_JOINED_WIDTH})` : `max(6%, ${TABLE_WIDTH})`,
              height: isRect
                ? (isPortrait ? '5%' : `max(12%, ${TABLE_RECT_WIDTH})`)
                : isJoined ? `max(9.5%, ${TABLE_JOINED_HEIGHT})` : `max(6%, ${TABLE_WIDTH})`,
              minHeight: isRect
                ? (isPortrait ? TABLE_RECT_HEIGHT : `max(5%, ${TABLE_RECT_WIDTH})`)
                : isJoined ? TABLE_JOINED_HEIGHT : TABLE_WIDTH,
              minWidth: isRect ? (isPortrait ? TABLE_RECT_WIDTH : `${TABLE_RECT_HEIGHT}`) : isJoined ? TABLE_JOINED_WIDTH : TABLE_WIDTH,
              // width: isRect ? (isPortrait ? `min(${TABLE_RECT_MIN_HEIGHT}px, 10%)` : `min(${TABLE_RECT_MIN_WIDTH}px, 20%)`) : `min(${TABLE_MIN_WIDTH}px, 10%)`,
              // height: isRect ? (isPortrait ? `min(${TABLE_RECT_MIN_WIDTH}px, 20%)` : `min(${TABLE_RECT_MIN_HEIGHT}px, 10%)`) : undefined,
              // minWidth: isRect ? (isPortrait ? 22 : `max(${TABLE_RECT_MIN_WIDTH}px, 20%)`) : `min(${TABLE_MIN_WIDTH}px, 10%)`,
              aspectRatio: isRect || isJoined ? 'unset' : '1 / 1',
              borderRadius: isRect || isJoined ? '7px' : table.shape === 'square' ? '16%' : '50%',
              '&::before': isJoined ? {
                content: '""',
                position: 'absolute',
                top: '22%',
                left: '14%',
                right: '14%',
                height: '3px',
                borderRadius: '2px',
                background: isOwn ? 'rgba(255,255,255,0.72)' : 'rgba(154,120,51,0.6)',
                pointerEvents: 'none',
              } : undefined,
              background: isOwn
                ? 'linear-gradient(135deg, #E0C97A 0%, #C9A84C 100%)'
                : isWarning
                  ? 'linear-gradient(145deg, rgba(255,255,253,0.94), rgba(211,80,70,0.08))'
                  : 'rgba(255,255,253,0.93)',
              border: isSelected
                ? '2.5px solid #4F86F7'
                : isOwn
                  ? '2px solid #9A7833'
                  : isWarning
                    ? '1.5px solid rgba(196,60,50,0.6)'
                    : '1.5px solid rgba(201,168,76,0.55)',
                    outline: isLookupHighlighted
                      ? '4px solid #1F9F51'
                      : editable && table.is_closed ? '3px solid #2E8B57' : 'none',
                    outlineOffset: 2,
                    animation: isLookupHighlighted ? 'floorTableLookupPulse 600ms ease-in-out 5' : 'none',
                    '@keyframes floorTableLookupPulse': {
                      '0%, 100%': { boxShadow: '0 0 0 2px rgba(31,159,81,0.2)' },
                      '50%': { boxShadow: '0 0 0 8px rgba(31,159,81,0.75)' },
                    },
              boxShadow: isOwn
                ? '0 0 0 5px rgba(201,168,76,0.18), 0 4px 14px rgba(201,168,76,0.35)'
                : isSelected
                  ? '0 0 0 3px rgba(79,134,247,0.22)'
                  : isWarning
                    ? '0 0 0 3px rgba(196,60,50,0.16), 0 2px 8px rgba(196,60,50,0.18)'
                    : '0 2px 8px rgba(0,0,0,0.1)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              cursor: editable ? 'grab' : 'pointer',
              zIndex: isOwn ? 4 : isSelected ? 3 : 2,
              touchAction: 'none',
              transition: editable ? 'box-shadow 0.15s' : 'transform 0.15s, box-shadow 0.15s',
              '&:hover': editable
                ? { boxShadow: isWarning ? '0 0 0 4px rgba(196,60,50,0.28)' : '0 0 0 4px rgba(201,168,76,0.3)', cursor: 'grab' }
                : { transform: `translate(-50%, -50%) scale(${hoverScale})`, zIndex: 5 },
              '&:active': { cursor: editable ? 'grabbing' : 'pointer' },
            }}
          >
            {/* Small warning dot — declined guest seated here */}
            {isWarning && !isOwn && (
              <Box sx={{
                position: 'absolute',
                top: -4,
                insetInlineEnd: -4,
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: '#C43C32',
                border: '1.5px solid #FDFAF3',
                boxShadow: '0 1px 4px rgba(196,60,50,0.5)',
              }} />
            )}

            {/* Table number */}
            <Typography sx={{
              fontSize: 'clamp(0.64rem, 1.82vw, 0.85rem)',
              fontWeight: 800,
              color: isOwn ? '#FAF7F2' : isWarning ? '#a3392f' : '#2C1810',
              lineHeight: 1,
              fontFamily: "'Frank Ruhl Libre', serif",
            }}>
              {table.table_number}
            </Typography>

            {/* Seat fill ratio — shown on regular tables that have guests */}
            {!isOwn && table.capacity > 0 && (
              <Typography sx={{
                fontSize: 'clamp(0.425rem, 1vw, 0.46rem)',
                color: isWarning ? 'rgba(163,57,47,0.75)' : 'rgba(154,120,51,0.65)',
                lineHeight: 1,
              }}>
                {table.guests.reduce((s, g) => s + getEffectivePartySize(g), 0)}/{table.capacity}
              </Typography>
            )}

            {/* Star for own table */}
            {isOwn && (
              <Typography sx={{
                fontSize: 'clamp(0.44rem, 1.1vw, 0.52rem)',
                color: '#FAF7F2',
                lineHeight: 1,
              }}>
                ★
              </Typography>
            )}
          </Box>
        );
      })}

      {/* ── Empty state ── */}
      {tables.length === 0 && elements.length === 0 && (
        <Box sx={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 1,
        }}>
          <Typography sx={{ fontSize: '2.2rem', opacity: 0.28 }}>🪑</Typography>
          <Typography sx={{ fontSize: '0.75rem', color: 'rgba(154,120,51,0.38)', fontWeight: 600 }}>
            אין שולחנות עדיין
          </Typography>
        </Box>
      )}
    </Box>
  );
}
import { useState, useEffect, useCallback, useRef } from 'react';
import {
    Box, Typography, Button, IconButton, TextField, Chip,
    CircularProgress, Alert, Autocomplete, Dialog,
    DialogTitle, DialogContent, DialogActions,
    Tooltip, Divider, ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CloseIcon from '@mui/icons-material/Close';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import CropSquareIcon from '@mui/icons-material/CropSquare';
import TableRowsIcon from '@mui/icons-material/TableRows';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined';
import { motion, AnimatePresence } from 'framer-motion';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import PublicIcon from '@mui/icons-material/Public';
import LockIcon from '@mui/icons-material/Lock';
import FloorPlanCanvas from '../../components/FloorPlanCanvas';
import { FloorPlanElement, UnassignedGuest, WeddingTableWithGuests } from '../../types/domain';
import { updatePublishTables, updateWeddingInfo } from '../../services/info.service';
import { useWeddingInfo } from '../../hooks/useWeddingInfo';
import {
    getAllTables,
    getTableMeals,
    createTable,
    updateTable,
    updateTablePosition,
    deleteTable,
    assignGuest,
    unassignGuest,
    getUnassignedGuests,
    swapTables,
} from '../../services/tables.service';
import { getEffectivePartySize, getEffectivePlusCount } from '../../utils/effectiveAttendance';
import { filterSeatingGuests, getSeatingGuestGroups, type SeatingGuestGroup } from '../../utils/seatingGuestGroups';
import { getTableMealSummary, type TableMealGuest } from '../../utils/tableMealSummary';
import { findFloorPlanElementPosition } from '../../utils/floorPlanGrid';
import VenueShareDialog from '../../components/VenueShareDialog';

const STAGE_LABEL_STORAGE_KEY = 'wedding.floorPlan.stageLabel';
const ENTRANCE_POSITION_STORAGE_KEY = 'wedding.floorPlan.entrancePosition';
const MIN_TABLE_SCALE_FACTOR = 0.5;
const MAX_TABLE_SCALE_FACTOR = 1.3;
const TABLE_SCALE_STEP = 0.05;
const DEFAULT_TABLE_SCALE_FACTOR = 1;

interface SeatedGuestOption {
    id: string;
    fullName: string;
    tableId: string;
    tableNumber: number;
    tableLabel: string | null;
}

function clampTableScaleFactor(value: number) {
    return clamp(Number(value) || DEFAULT_TABLE_SCALE_FACTOR, MIN_TABLE_SCALE_FACTOR, MAX_TABLE_SCALE_FACTOR);
}

// ─── Types ───────────────────────────────────────────────────

// פונקציית עזר חדשה - סטיילינג לפי סטטוס RSVP, בשימוש רק במסך העריכה (חתן/כלה)

function getGuestChipStyle(rsvpStatus?: 'PENDING' | 'COMING' | 'NOT_COMING') {
    if (rsvpStatus === 'COMING') {
        return {
            background: 'rgba(46,139,87,0.12)',
            border: '1px solid rgba(46,139,87,0.35)',
            color: '#1f6b42',
            '& .MuiChip-deleteIcon': { color: '#4a8f68' },
        };
    }
    if (rsvpStatus === 'NOT_COMING') {
        return {
            background: 'rgba(185,71,61,0.1)',
            border: '1px solid rgba(185,71,61,0.35)',
            color: '#a3392f',
            '& .MuiChip-deleteIcon': { color: '#c05a4f' },
        };
    }
    return {
        background: 'rgba(201,168,76,0.12)',
        border: '1px solid rgba(201,168,76,0.3)',
        color: '#2C1810',
        '& .MuiChip-deleteIcon': { color: '#A08070' },
    };
}

// ─── Component ───────────────────────────────────────────────

export default function SeatingEditor() {
    const { info } = useWeddingInfo();
    const weddingId = info?.id ?? null;
    const [tables, setTables] = useState<WeddingTableWithGuests[]>([]);
    const [elements, setElements] = useState<FloorPlanElement[]>([]);
    const elementsRef = useRef<FloorPlanElement[]>([]);
    const savingElementsRef = useRef(false);
    const [isSavingElements, setIsSavingElements] = useState(false);
    const [elementDialogOpen, setElementDialogOpen] = useState(false);
    const [elementEditId, setElementEditId] = useState<string | null>(null);
    const [elementName, setElementName] = useState('');
    const [elementShape, setElementShape] = useState<'square' | 'rect'>('square');
    const [elementAngle, setElementAngle] = useState('0');
    const [unassigned, setUnassigned] = useState<UnassignedGuest[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [mealDialogOpen, setMealDialogOpen] = useState(false);
    const [swapDialogOpen, setSwapDialogOpen] = useState(false);
    const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
    const [swapError, setSwapError] = useState<string | null>(null);
    const [isSwapping, setIsSwapping] = useState(false);
    const [tableMeals, setTableMeals] = useState<TableMealGuest[]>([]);
    const [loadingMeals, setLoadingMeals] = useState(false);
    const [mealError, setMealError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isSavingClosed, setIsSavingClosed] = useState(false);
    const [isSavingLabel, setIsSavingLabel] = useState(false);
    const [labelSaved, setLabelSaved] = useState(false);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [unassignedListType, setUnassignedListType] = useState<'all' | 'confirmed' | null>(null);
    const [guestSearchValue, setGuestSearchValue] = useState<SeatedGuestOption | null>(null);
    const [highlightedTableId, setHighlightedTableId] = useState<string | null>(null);
    const lookupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // ── "Add table" dialog local state ──
    const [newNum, setNewNum] = useState('');
    const [newCap, setNewCap] = useState(10);
    const [newLabel, setNewLabel] = useState('');
    const [newShape, setNewShape] = useState<'round' | 'square' | 'rect' | 'joined'>('round');
    const [newOrientation, setNewOrientation] = useState<'h' | 'v'>('h');
    const [stageLabel, setStageLabel] = useState(() => {
        if (typeof window === 'undefined') return 'חופה';
        const stored = window.localStorage.getItem(STAGE_LABEL_STORAGE_KEY);
        return stored?.trim() ? stored : 'חופה';
    });
    const [entrancePosition, setEntrancePosition] = useState<'right' | 'bottom' | 'left'>('bottom');
    const [entranceSaved, setEntranceSaved] = useState(false);
    const [isPublishedTables, setIsPublishedTables] = useState(false);
    const [isSavingPublish, setIsSavingPublish] = useState(false);
    const [tableScaleFactor, setTableScaleFactor] = useState(DEFAULT_TABLE_SCALE_FACTOR);
    const [isSavingScale, setIsSavingScale] = useState(false);
    const [showGrid, setShowGrid] = useState(true);

    // ── Editable copy of selected table fields ──
    const [editNum, setEditNum] = useState('');
    const [editLabel, setEditLabel] = useState('');
    const [editCap, setEditCap] = useState(10);
    const [guestToAdd, setGuestToAdd] = useState<UnassignedGuest | null>(null);
    const [confirmedGuestToAdd, setConfirmedGuestToAdd] = useState<UnassignedGuest | null>(null);
    const [selectedGuestGroup, setSelectedGuestGroup] = useState<SeatingGuestGroup | null>(null);

    // ── Load data ─────────────────────────────────────────────

    const reload = useCallback(async () => {
        try {
            const [t, u] = await Promise.all([getAllTables(weddingId), getUnassignedGuests(weddingId)]);
            setTables(t);
            setUnassigned(u);
        } catch {
            setError('שגיאה בטעינת נתונים');
        }
    }, [weddingId]);

    useEffect(() => {
        if (!info) return;
        setIsPublishedTables(info.is_tables_published);
        setTableScaleFactor(clampTableScaleFactor(info.table_scale_factor ?? DEFAULT_TABLE_SCALE_FACTOR));
        setEntrancePosition(info.entrance_position ?? 'bottom');
        elementsRef.current = info.floor_plan_elements ?? [];
        setElements(elementsRef.current);

        if (!info.stage_label?.trim()) return;
        setStageLabel(info.stage_label);
        window.localStorage.setItem(STAGE_LABEL_STORAGE_KEY, info.stage_label);
    }, [info]);

    useEffect(() => {
        if (!weddingId) return;

        const load = async () => {
            setLoading(true);
            await reload();
            setLoading(false);
        };

        load();
    }, [weddingId, reload]);

    useEffect(() => () => {
        if (lookupTimeoutRef.current) clearTimeout(lookupTimeoutRef.current);
    }, []);

    useEffect(() => {
        if (!mealDialogOpen || !selectedId) return;
        let active = true;
        setLoadingMeals(true);
        setMealError(null);
        setTableMeals([]);
        getTableMeals(selectedId).then(meals => {
            if (active) setTableMeals(meals);
        }).catch(() => {
            if (active) setMealError('שגיאה בטעינת סיכום המנות');
        }).finally(() => {
            if (active) setLoadingMeals(false);
        });
        return () => { active = false; };
    }, [mealDialogOpen, selectedId]);

    // ── Sync edit fields when selection changes ───────────────

    useEffect(() => {
        const t = tables.find(t => t.id === selectedId);
        if (t) {
            setEditNum(String(t.table_number));
            setEditLabel(t.label ?? '');
            setEditCap(t.capacity);
        }
    }, [selectedId, tables]);

    // ── Helpers ───────────────────────────────────────────────

    const selectedTable = tables.find(t => t.id === selectedId) ?? null;
    const swapTarget = tables.find(table => table.id === swapTargetId) ?? null;
    const selectedCount = selectedTable?.guests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0) ?? 0;
    const targetCount = swapTarget?.guests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0) ?? 0;
    const selectedOverflow = Boolean(selectedTable && swapTarget && targetCount > selectedTable.capacity);
    const targetOverflow = Boolean(selectedTable && swapTarget && selectedCount > swapTarget.capacity);
    const hasUnsavedTableDetails = Boolean(selectedTable && (
        editNum !== String(selectedTable.table_number)
        || editLabel !== (selectedTable.label ?? '')
        || editCap !== selectedTable.capacity
    ));
    const mealSummary = getTableMealSummary(tableMeals);
    const seatedGuestOptions = tables
        .flatMap(table => table.guests.map(guest => ({
            id: guest.id,
            fullName: guest.full_name,
            tableId: table.id,
            tableNumber: table.table_number,
            tableLabel: table.label,
        })))
        .sort((guestA, guestB) => guestA.fullName.localeCompare(guestB.fullName, 'he'));
    const guestGroups = getSeatingGuestGroups(unassigned, selectedGuestGroup);
    const filteredUnassignedGuests = filterSeatingGuests(unassigned, selectedGuestGroup);
    const confirmedUnassignedGuests = filterSeatingGuests(unassigned, selectedGuestGroup, true);

    function handleSelectTable(id: string) {
        if (id !== selectedId) setMealDialogOpen(false);
        if (id !== selectedId) setSelectedGuestGroup(null);
        setSelectedId(id);
        setGuestToAdd(null);
        setConfirmedGuestToAdd(null);
    }

    function handleFindSeatedGuest(guest: SeatedGuestOption | null) {
        setGuestSearchValue(guest);
        if (!guest) return;

        handleSelectTable(guest.tableId);
        setHighlightedTableId(guest.tableId);
        if (lookupTimeoutRef.current) clearTimeout(lookupTimeoutRef.current);
        lookupTimeoutRef.current = setTimeout(() => {
            setHighlightedTableId(null);
            lookupTimeoutRef.current = null;
        }, 3000);

        requestAnimationFrame(() => {
            document.querySelector<HTMLElement>('[data-tour-anchor="seating-floorplan"]')?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
            });
        });
    }

    async function handleClosedChange(isClosed: boolean) {
        if (!selectedTable || isSavingClosed || selectedTable.is_closed === isClosed) return;
        const tableId = selectedTable.id;
        setIsSavingClosed(true);
        setTables(prev => prev.map(table => table.id === tableId ? { ...table, is_closed: isClosed } : table));
        try {
            await updateTable(tableId, { is_closed: isClosed });
        } catch {
            setError('שגיאה בשמירת מצב השולחן');
            await reload();
        } finally {
            setIsSavingClosed(false);
        }
    }

    function handleGuestGroupChange(group: SeatingGuestGroup | null) {
        setSelectedGuestGroup(group);
        setGuestToAdd(null);
        setConfirmedGuestToAdd(null);
    }

    function getGuestOptionLabel(guest: UnassignedGuest) {
        const plus = getEffectivePlusCount(guest);
        const attendance = getEffectivePartySize(guest) === 0 ? ' (לא מגיע)' : plus > 0 ? ` (+${plus})` : '';
        return `${guest.full_name}${attendance} · ${guest.group_name || 'ללא קבוצה'}`;
    }

    function openAddDialog() {
        setNewNum('');
        setNewCap(10);
        setNewLabel('');
        setNewShape('round');
        setNewOrientation('h');
        setAddDialogOpen(true);
    }

    function handleNewShapeChange(shape: 'round' | 'square' | 'rect' | 'joined') {
        setNewShape(shape);
        setNewCap(shape === 'square' ? 12 : shape === 'rect' ? 22 : shape === 'joined' ? 18 : 10);
    }

    function handleStageLabelChange(value: string) {
        setStageLabel(value);
        setLabelSaved(false);
    }

    async function handleSaveStageLabelToServer() {
        setIsSavingLabel(true);
        try {
            if (!weddingId) return;
            await updateWeddingInfo({ stage_label: stageLabel.trim() || 'חופה' }, weddingId);
            window.localStorage.setItem(STAGE_LABEL_STORAGE_KEY, stageLabel.trim() || 'חופה');
            setLabelSaved(true);
            setTimeout(() => setLabelSaved(false), 2500);
        } catch {
            setError('שגיאה בשמירת הכיתוב');
        } finally {
            setIsSavingLabel(false);
        }
    }

    async function handleTogglePublishedTables() {
        const nextValue = !isPublishedTables;

        setIsPublishedTables(nextValue);
        setIsSavingPublish(true);

        try {
            if (!weddingId) return;
            await updatePublishTables(nextValue, weddingId);
        } catch {
            setIsPublishedTables(!nextValue);
            setError('שגיאה בעדכון מצב פרסום ההושבה');
        } finally {
            setIsSavingPublish(false);
        }
    }

    async function handleEntrancePositionChange(value: 'right' | 'bottom' | 'left') {
        if (!weddingId) return;
        const previous = entrancePosition;
        setEntrancePosition(value);
        try {
            await updateWeddingInfo({ entrance_position: value }, weddingId);
            window.localStorage.setItem(ENTRANCE_POSITION_STORAGE_KEY, value);
            setEntranceSaved(true);
        } catch {
            setEntrancePosition(previous);
            setError('שגיאה בשמירת מיקום הכניסה');
        }
    }

    async function persistTableScale(nextScale: number, previousScale: number) {
        setIsSavingScale(true);
        try {
            if (!weddingId) return;
            const updated = await updateWeddingInfo({ table_scale_factor: nextScale }, weddingId);
            setTableScaleFactor(clampTableScaleFactor(updated.table_scale_factor ?? nextScale));
        } catch {
            setTableScaleFactor(previousScale);
            setError('שגיאה בשמירת קנה המידה של המפה');
        } finally {
            setIsSavingScale(false);
        }
    }

    function handleAdjustTableScale(direction: -1 | 1) {
        if (isSavingScale) return;
        const previousScale = tableScaleFactor;
        const nextScale = clampTableScaleFactor(
            Number((tableScaleFactor + direction * TABLE_SCALE_STEP).toFixed(2))
        );

        if (nextScale === previousScale) return;

        setTableScaleFactor(nextScale);
        void persistTableScale(nextScale, previousScale);
    }

    function handleResetTableScale() {
        if (isSavingScale) return;
        const previousScale = tableScaleFactor;
        const nextScale = DEFAULT_TABLE_SCALE_FACTOR;
        if (nextScale === previousScale) return;

        setTableScaleFactor(nextScale);
        void persistTableScale(nextScale, previousScale);
    }

    // ── Drag end → save position ──────────────────────────────

    async function handleDragEnd(id: string, posX: number, posY: number) {
        // Guard: never send NaN/Infinity to the server
        if (!Number.isFinite(posX) || !Number.isFinite(posY)) return;
        setTables(prev => prev.map(t => t.id === id ? { ...t, pos_x: posX, pos_y: posY } : t));
        try {
            await updateTablePosition(id, posX, posY);
        } catch {
            await reload();
        }
    }

    async function persistElements(next: FloorPlanElement[]): Promise<boolean> {
        if (!weddingId || savingElementsRef.current) return false;
        const previous = elementsRef.current;
        savingElementsRef.current = true;
        setIsSavingElements(true);
        elementsRef.current = next;
        setElements(next);
        try {
            await updateWeddingInfo({ floor_plan_elements: next }, weddingId);
            return true;
        } catch {
            elementsRef.current = previous;
            setElements(previous);
            setError('שגיאה בשמירת האלמנטים במפת ההושבה');
            return false;
        } finally {
            savingElementsRef.current = false;
            setIsSavingElements(false);
        }
    }

    function openElementDialog(element?: FloorPlanElement) {
        setElementEditId(element?.id ?? null);
        setElementName(element?.name ?? '');
        setElementShape(element?.shape ?? 'square');
        setElementAngle(String(element?.angle ?? 0));
        setElementDialogOpen(true);
    }

    async function handleSaveElement() {
        const angle = Number(elementAngle);
        if (!elementName.trim() || !elementAngle.trim() || !Number.isFinite(angle)) return;
        const existing = elementsRef.current.find(element => element.id === elementEditId);
        if (elementEditId && !existing) return;
        const position = existing ?? findFloorPlanElementPosition([...tables, ...elementsRef.current]);
        const element: FloorPlanElement = {
            id: existing?.id ?? crypto.randomUUID(),
            name: elementName.trim(),
            shape: elementShape,
            angle: ((angle % 360) + 360) % 360,
            pos_x: position.pos_x,
            pos_y: position.pos_y,
        };
        const next = existing ? elementsRef.current.map(item => item.id === existing.id ? element : item) : [...elementsRef.current, element];
        if (await persistElements(next)) setElementDialogOpen(false);
    }

    async function handleDeleteElement() {
        if (!elementEditId || !window.confirm('למחוק את האלמנט מהמפה?')) return;
        if (await persistElements(elementsRef.current.filter(element => element.id !== elementEditId))) setElementDialogOpen(false);
    }

    function handleElementDragEnd(id: string, posX: number, posY: number) {
        if (!Number.isFinite(posX) || !Number.isFinite(posY)) return;
        void persistElements(elementsRef.current.map(element => element.id === id ? { ...element, pos_x: posX, pos_y: posY } : element));
    }

    // ── Add table ─────────────────────────────────────────────

    async function handleAddTable() {
        const num = Number(newNum);
        if (!Number.isInteger(num) || num < 1 || num > 2147483647) return;
        if (tables.some(t => t.table_number === num)) {
            setError('מספר שולחן זה כבר קיים. בחר מספר אחר.');
            return;
        }
        setIsSaving(true);
        try {
            // Spread new tables evenly — place at a random free-ish spot
            const angle = (tables.length * 137.5) % 360;  // golden angle distribution
            const radius = 30;
            const posX = Math.round(clamp(50 + radius * Math.cos((angle * Math.PI) / 180), 10, 90));
            const posY = Math.round(clamp(50 + radius * 0.6 * Math.sin((angle * Math.PI) / 180), 20, 80));

            const newTable = await createTable({
                wedding_id: weddingId ?? -1,
                table_number: num,
                label: newLabel.trim() || undefined,
                capacity: newCap,
                shape: newShape,
                orientation: newShape === 'rect' ? newOrientation : undefined,
                pos_x: posX,
                pos_y: posY,
            });
            setTables(prev => [...prev, newTable]);
            setSelectedId(newTable.id);
            setAddDialogOpen(false);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'שגיאה ביצירת שולחן';
            setError(msg);
        } finally {
            setIsSaving(false);
        }
    }

    // ── Save label / capacity ─────────────────────────────────

    async function handleSaveDetails() {
        if (!selectedId) return;
        const num = Number(editNum);
        if (!Number.isInteger(num) || num < 1 || num > 2147483647 || tables.some(t => t.id !== selectedId && t.table_number === num)) return;
        setIsSaving(true);
        try {
            await updateTable(selectedId, { table_number: num, label: editLabel.trim() || null, capacity: editCap });
            setTables(prev => prev.map(t =>
                t.id === selectedId ? { ...t, table_number: num, label: editLabel.trim() || null, capacity: editCap } : t,
            ));
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'שגיאה בשמירת פרטי שולחן');
        } finally {
            setIsSaving(false);
        }
    }

    // ── Change shape (auto-saves) ─────────────────────────────

    async function handleShapeChange(_e: React.MouseEvent, shape: 'round' | 'square' | 'rect' | 'joined' | null) {
        if (!selectedId || !shape) return;
        const orientation = shape === 'rect'
            ? (tables.find(t => t.id === selectedId)?.orientation ?? 'h')
            : null;
        setTables(prev => prev.map(t => t.id === selectedId ? { ...t, shape, orientation } : t));
        try {
            await updateTable(selectedId, { shape, orientation });
        } catch {
            setError('שגיאה בשינוי צורת השולחן');
            await reload();
        }
    }

    async function handleOrientationChange(_e: React.MouseEvent, orientation: 'h' | 'v' | null) {
        if (!selectedId || !orientation) return;
        setTables(prev => prev.map(t => t.id === selectedId ? { ...t, orientation } : t));
        try {
            await updateTable(selectedId, { orientation });
        } catch {
            setError('שגיאה בשינוי כיוון השולחן');
            await reload();
        }
    }

    // ── Assign guest ──────────────────────────────────────────

    async function handleAssignGuest(guest: UnassignedGuest | null) {
        if (!selectedId || !guest) return;

        setIsSaving(true);

        try {
            await assignGuest(selectedId, guest.id);

            setGuestToAdd(null);
            setConfirmedGuestToAdd(null);

            await reload();
        } catch {
            setError('שגיאה בשיבוץ אורח');
        } finally {
            setIsSaving(false);
        }
    }

    async function handleAssignGuestGroup(guests: UnassignedGuest[]) {
        if (!selectedId || !selectedGuestGroup || guests.length === 0 || !selectedTable) return;

        const seatedCount = selectedTable.guests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0);
        const availableSeats = Math.max(0, selectedTable.capacity - seatedCount);
        const groupSeats = guests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0);

        if (groupSeats > availableSeats) {
            setError(`לא ניתן לשבץ את כל הקבוצה: נדרשים ${groupSeats} כיסאות, אך נותרו ${availableSeats} בלבד בשולחן.`);
            return;
        }

        setIsSaving(true);
        try {
            for (const guest of guests) {
                await assignGuest(selectedId, guest.id);
            }
            setGuestToAdd(null);
            setConfirmedGuestToAdd(null);
            await reload();
        } catch {
            setError('שגיאה בשיבוץ הקבוצה. ייתכן שחלק מהמוזמנים שובצו; הרשימה עודכנה.');
            await reload();
        } finally {
            setIsSaving(false);
        }
    }

    // ── Unassign guest ────────────────────────────────────────

    async function handleUnassignGuest(guestId: string) {
        setIsSaving(true);
        try {
            await unassignGuest(guestId);
            await reload();
        } catch {
            setError('שגיאה בהסרת אורח');
        } finally {
            setIsSaving(false);
        }
    }

    // ── Delete table ──────────────────────────────────────────

    async function handleDeleteTable() {
        if (!deleteConfirmId) return;
        setIsSaving(true);
        try {
            await deleteTable(deleteConfirmId);
            setTables(prev => prev.filter(t => t.id !== deleteConfirmId));
            if (selectedId === deleteConfirmId) setSelectedId(null);
            setDeleteConfirmId(null);
            await reload();
        } catch {
            setError('שגיאה במחיקת שולחן');
        } finally {
            setIsSaving(false);
        }
    }

    async function handleSwapTables() {
        if (!selectedTable || !swapTarget || selectedOverflow || targetOverflow || isSwapping) return;
        setIsSwapping(true);
        setSwapError(null);
        try {
            await swapTables(selectedTable.id, swapTarget.id);
            await reload();
            setSwapDialogOpen(false);
        } catch (err) {
            setSwapError(err instanceof Error ? err.message : 'שגיאה בהחלפת שולחנות');
            await reload();
        } finally {
            setIsSwapping(false);
        }
    }

    // ── Render ────────────────────────────────────────────────

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', pt: 6 }}>
                <CircularProgress sx={{ color: '#C9A84C' }} />
            </Box>
        );
    }

    const totalGuests = tables.reduce((s, t) => s + t.guests.reduce((gs, g) => gs + getEffectivePartySize(g), 0), 0);
    const unassignedCount = unassigned.reduce((s, g) => s + getEffectivePartySize(g), 0);
    const unassignedConfirmedCount = unassigned
        .filter(g => g.rsvp_status === 'COMING')
        .reduce((s, g) => s + getEffectivePartySize(g), 0);
    const unassignedListGuests = unassignedListType === 'confirmed'
        ? unassigned.filter(g => g.rsvp_status === 'COMING')
        : unassigned;
    const unassignedListPeopleCount = unassignedListGuests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0);
    const decliningAssignedCount = tables.reduce(
        (s, t) => s + t.guests.filter(g => g.rsvp_status === 'NOT_COMING').length,
        0
    );
    const tableIdsWithDeclinedGuest = new Set(
        tables.filter(t => t.guests.some(g => g.rsvp_status === 'NOT_COMING')).map(t => t.id)
    );
    const parsedNewTableNumber = Number(newNum);
    const isNewTableNumberInvalid = !Number.isInteger(parsedNewTableNumber) || parsedNewTableNumber < 1 || parsedNewTableNumber > 2147483647;
    const isDuplicateTableNumber =
        !isNewTableNumberInvalid && tables.some(t => t.table_number === parsedNewTableNumber);
    const parsedEditTableNumber = Number(editNum);
    const isEditTableNumberInvalid = !Number.isInteger(parsedEditTableNumber) || parsedEditTableNumber < 1 || parsedEditTableNumber > 2147483647;
    const isDuplicateEditTableNumber = !isEditTableNumberInvalid && tables.some(t => t.id !== selectedId && t.table_number === parsedEditTableNumber);

    return (
        <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            {error && (
                <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: 2 }}>
                    {error}
                </Alert>
            )}
            {info && !info.entrance_position && !entranceSaved && (() => {
                const previous = window.localStorage.getItem(ENTRANCE_POSITION_STORAGE_KEY);
                if (previous !== 'left' && previous !== 'right') return null;
                return <Alert severity="info" sx={{ mb: 2 }} action={<Button size="small" onClick={() => void handleEntrancePositionChange(previous)}>שמירת המיקום הקודם</Button>}>
                    בדפדפן זה נמצא מיקום כניסה קודם ({previous === 'left' ? 'שמאל' : 'ימין'}). אשרו אותו לאירוע זה או בחרו מיקום אחר במפה.
                </Alert>;
            })()}

            {/* ── Toolbar ─────────────────────────────────────── */}
            <Box sx={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                mb: 2, flexWrap: 'wrap', gap: 1,
            }}>
                <Box>
                    <Typography variant="h6" sx={{
                        fontFamily: "'Frank Ruhl Libre', serif",
                        fontWeight: 700, color: '#2C1810',
                    }}>
                        עריכת סידור הושבה
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#A08070' }}>
                        {tables.length} שולחנות · {totalGuests} מוזמנים משובצים
                    </Typography>
                </Box>
                <Button
                    data-tour-anchor="seating-add-table-button"
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={openAddDialog}
                    size="small"
                    sx={{
                        background: 'linear-gradient(135deg, #E0C97A, #C9A84C)',
                        color: '#2C1810',
                        fontWeight: 700,
                        borderRadius: 2,
                        boxShadow: '0 3px 10px rgba(201,168,76,0.35)',
                        '&:hover': { background: 'linear-gradient(135deg, #E8D490, #D4A855)' },
                    }}
                >
                    הוסף שולחן
                </Button>
                <Button variant="outlined" size="small" startIcon={<AddIcon />} disabled={isSavingElements || elements.length >= 100} onClick={() => openElementDialog()}>
                    הוסף אלמנט
                </Button>
                <VenueShareDialog />

                <Box sx={{ display: 'flex', gap: 1, mt: 0.5, mb: 0.5, alignItems: 'center' }}>
                    {unassignedCount > 0 && (
                        <Chip
                            icon={<PeopleOutlineIcon sx={{ fontSize: 16 }} />}
                            label={`${unassignedCount} ללא שולחן`}
                            size="small"
                            clickable
                            aria-label="הצגת כל האורחים ללא שולחן"
                            onClick={() => setUnassignedListType('all')}
                            sx={{ background: 'rgba(220,80,80,0.1)', color: '#B03030', border: '1px solid rgba(220,80,80,0.25)', fontWeight: 600 }}
                        />
                    )}
                    {(
                        <Chip
                            icon={<PeopleOutlineIcon sx={{ fontSize: 16 }} />}
                            label={unassignedConfirmedCount > 0 ? `${unassignedConfirmedCount} שאישרו ללא שולחן` : "כל המוזמנים שאישרו משובצים"}
                            size="small"
                            clickable
                            aria-label="הצגת אורחים שאישרו וטרם שובצו"
                            onClick={() => setUnassignedListType('confirmed')}
                            sx={{ background: 'rgba(46,139,87,0.12)', color: '#1f6b42', border: '1px solid rgba(46,139,87,0.3)', fontWeight: 600 }}
                        />
                    )}
                    {decliningAssignedCount > 0 && (
                        <Chip
                            icon={<PeopleOutlineIcon sx={{ fontSize: 16 }} />}
                            label={`${decliningAssignedCount} סירבו אך משובצים`}
                            size="small"
                            sx={{ background: 'rgba(185,71,61,0.1)', color: '#a3392f', border: '1px solid rgba(185,71,61,0.3)', fontWeight: 600 }}
                        />
                    )}
                </Box>
            </Box>

            {/* ── Floor Plan ─────────────────────────────────── */}
            <Box
                data-tour-anchor="seating-publish-toggle"
                sx={{
                    mb: 2,
                    p: 2,
                    borderRadius: 3,
                    border: '1px solid rgba(201,168,76,0.22)',
                    background:
                        isPublishedTables
                            ? 'linear-gradient(135deg,#F5FFF7,#ECF9F0)'
                            : 'linear-gradient(135deg,#FFFDF8,#FAF4E8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                    transition: 'all .25s',
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Box
                        sx={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background:
                                isPublishedTables
                                    ? 'rgba(76,175,80,.12)'
                                    : 'rgba(201,168,76,.14)',
                        }}
                    >
                        {isPublishedTables ? (
                            <PublicIcon sx={{ color: '#2E7D32' }} />
                        ) : (
                            <LockIcon sx={{ color: '#9A7833' }} />
                        )}
                    </Box>

                    <Box>
                        <Typography
                            sx={{
                                fontWeight: 700,
                                color: '#2C1810',
                                fontSize: '1rem',
                            }}
                        >
                            מצב הצגת סידור ההושבה לאורחים
                        </Typography>

                        <Typography
                            variant="body2"
                            sx={{
                                color: '#8A7A69',
                                mt: .2,
                            }}
                        >
                            {isPublishedTables
                                ? 'האורחים יכולים לצפות בסידור השולחנות.'
                                : 'סידור השולחנות מוסתר כרגע מהאורחים.'}
                        </Typography>
                    </Box>
                </Box>
                <Tooltip title={isPublishedTables ? 'הסתר סידור ההושבה מהאורחים' : 'אפשר צפייה בסידור ההושבה לאורחים'}>
                    <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                            <Switch
                                checked={isPublishedTables}
                                disabled={isSavingPublish}
                                onChange={handleTogglePublishedTables}
                                color="success"
                                sx={{
                                    '& .MuiSwitch-switchBase.Mui-checked': {
                                        color: '#4CAF50',
                                    },
                                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                        backgroundColor: '#66BB6A',
                                    },
                                }}
                            />
                        }
                        label=""
                    />
                </Tooltip>
            </Box>
            <Box sx={{ mb: 2, mt: 3, display: 'flex', justifyContent: 'flex-start', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <TextField
                        label="כיתוב על האזור העליון"
                        value={stageLabel}
                        onChange={(e) => handleStageLabelChange(e.target.value)}
                        size="small"
                        placeholder="למשל: חופה / במה / בר"
                        inputProps={{ maxLength: 30 }}
                        sx={{ width: { xs: 210, sm: 240 } }}
                    />
                    <Tooltip title={labelSaved ? 'נשמר!' : 'שמור כיתוב'}>
                        <span>
                            <IconButton
                                onClick={handleSaveStageLabelToServer}
                                disabled={isSavingLabel}
                                size="small"
                                sx={{
                                    color: labelSaved ? '#4caf50' : '#9A7833',
                                    border: '1px solid',
                                    borderColor: labelSaved ? 'rgba(76,175,80,0.45)' : 'rgba(201,168,76,0.45)',
                                    borderRadius: 1.5,
                                    p: 0.65,
                                    transition: 'all 0.25s',
                                    '&:hover': { background: 'rgba(201,168,76,0.12)' },
                                }}
                            >
                                {isSavingLabel
                                    ? <CircularProgress size={16} sx={{ color: '#C9A84C' }} />
                                    : labelSaved
                                        ? <CheckCircleOutlineIcon sx={{ fontSize: 18 }} />
                                        : <SaveOutlinedIcon sx={{ fontSize: 18 }} />
                                }
                            </IconButton>
                        </span>
                    </Tooltip>
                </Box>

                <ToggleButtonGroup
                    value={entrancePosition}
                    exclusive
                    onChange={(_e, v) => v && handleEntrancePositionChange(v)}
                    size="small"
                    sx={{
                        '& .MuiToggleButton-root': {
                            borderColor: 'rgba(201,168,76,0.35)',
                            color: '#9A7833',
                            minWidth: 66,
                            '&.Mui-selected': {
                                background: 'rgba(201,168,76,0.18)',
                                color: '#2C1810',
                                borderColor: 'rgba(201,168,76,0.6)',
                            },
                        },
                    }}
                >
                    <ToggleButton value="right">ימין</ToggleButton>
                    <ToggleButton value="bottom">למטה</ToggleButton>
                    <ToggleButton value="left">שמאל</ToggleButton>
                </ToggleButtonGroup>

                <FormControlLabel
                    control={<Switch checked={showGrid} onChange={event => setShowGrid(event.target.checked)} size="small" />}
                    label="רשת והצמדה"
                    sx={{ m: 0, color: '#9A7833', '& .MuiFormControlLabel-label': { fontSize: '0.875rem', fontWeight: 600 } }}
                />

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.35, border: '1px solid rgba(201,168,76,0.3)', borderRadius: 1.5, px: 0.55, py: 0.3 }}>
                    <Tooltip title="הקטן שולחנות כדי לפנות יותר מקום באולם">
                        <span>
                            <IconButton
                                onClick={() => handleAdjustTableScale(-1)}
                                disabled={isSavingScale || tableScaleFactor <= MIN_TABLE_SCALE_FACTOR}
                                size="small"
                                sx={{ color: '#9A7833' }}
                            >
                                <RemoveCircleOutlineIcon sx={{ fontSize: 19 }} />
                            </IconButton>
                        </span>
                    </Tooltip>

                    <Typography sx={{ minWidth: 44, textAlign: 'center', color: '#2C1810', fontWeight: 700, fontSize: '0.86rem' }}>
                        {Math.round(tableScaleFactor * 100)}%
                    </Typography>

                    <Tooltip title="הגדל שולחנות להצגה מרווחת יותר">
                        <span>
                            <IconButton
                                onClick={() => handleAdjustTableScale(1)}
                                disabled={isSavingScale || tableScaleFactor >= MAX_TABLE_SCALE_FACTOR}
                                size="small"
                                sx={{ color: '#9A7833' }}
                            >
                                <AddCircleOutlineIcon sx={{ fontSize: 19 }} />
                            </IconButton>
                        </span>
                    </Tooltip>

                    <Tooltip title="איפוס קנה מידה ל-100%">
                        <span>
                            <Button
                                size="small"
                                onClick={handleResetTableScale}
                                disabled={isSavingScale || tableScaleFactor === DEFAULT_TABLE_SCALE_FACTOR}
                                sx={{
                                    color: '#9A7833',
                                    minWidth: 42,
                                    px: 0.8,
                                    fontWeight: 700,
                                }}
                            >
                                איפוס
                            </Button>
                        </span>
                    </Tooltip>
                </Box>
            </Box>

            <Box sx={{ mb: 1.5, maxWidth: { xs: '100%', sm: 420 } }}>
                <Autocomplete<SeatedGuestOption>
                    options={seatedGuestOptions}
                    value={guestSearchValue}
                    onChange={(_, guest) => handleFindSeatedGuest(guest)}
                    getOptionLabel={guest => guest.fullName}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    noOptionsText={seatedGuestOptions.length > 0 ? 'לא נמצאו אורחים תואמים' : 'אין עדיין אורחים משובצים'}
                    renderOption={(props, guest) => (
                        <Box component="li" {...props} key={guest.id}>
                            <Box>
                                <Typography sx={{ fontWeight: 600 }}>{guest.fullName}</Typography>
                                <Typography variant="caption" sx={{ color: '#8E7460' }}>
                                    שולחן {guest.tableNumber}{guest.tableLabel ? ` · ${guest.tableLabel}` : ''}
                                </Typography>
                            </Box>
                        </Box>
                    )}
                    renderInput={params => (
                        <TextField {...params} label="חיפוש אורח משובץ" placeholder="הקלד שם אורח" size="small" />
                    )}
                />
            </Box>

            <motion.div
                data-tour-anchor="seating-floorplan"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
            >
                <FloorPlanCanvas
                    tables={tables}
                    elements={elements}
                    elementsLocked={isSavingElements}
                    onSelectElement={id => { const element = elements.find(item => item.id === id); if (element) openElementDialog(element); }}
                    onElementDragEnd={handleElementDragEnd}
                    stageLabel={stageLabel}
                    entrancePosition={entrancePosition}
                    tableScaleFactor={tableScaleFactor}
                    editable
                    showGrid={showGrid}
                    selectedId={selectedId}
                    highlightedTableId={highlightedTableId}
                    onSelectTable={handleSelectTable}
                    onDragEnd={handleDragEnd}
                    warningTableIds={tableIdsWithDeclinedGuest}
                />
            </motion.div>

            <Typography variant="caption" sx={{
                display: 'block', textAlign: 'center', mt: 1, color: 'rgba(154,120,51,0.5)',
            }}>
                גרור שולחנות לסדר אותם · לחץ לבחירה ועריכה
            </Typography>

            {/* ── Selected Table Panel ────────────────────────── */}
            <AnimatePresence>
                {selectedTable && (
                    <motion.div
                        key={selectedTable.id}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                    >
                        <Box sx={{
                            mt: 2,
                            borderRadius: 3,
                            background: 'linear-gradient(145deg, rgba(253,250,243,0.95), rgba(245,237,217,0.9))',
                            border: '1.5px solid rgba(201,168,76,0.3)',
                            boxShadow: '0 4px 20px rgba(201,168,76,0.12)',
                            overflow: 'hidden',
                        }}>
                            {/* Panel header */}
                            <Box sx={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1,
                                px: 2, py: 1.5,
                                background: 'rgba(201,168,76,0.08)',
                                borderBottom: '1px solid rgba(201,168,76,0.2)',
                            }}>
                                <Typography sx={{
                                    fontFamily: "'Frank Ruhl Libre', serif",
                                    fontWeight: 700, color: '#2C1810', fontSize: '1rem',
                                }}>
                                    שולחן {selectedTable.table_number}
                                    {selectedTable.label && (
                                        <Typography component="span" sx={{ fontSize: '0.8rem', color: '#A08070', mr: 1 }}>
                                            {' — '}{selectedTable.label}
                                        </Typography>
                                    )}
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 0.5 }}>
                                    <Tooltip title={hasUnsavedTableDetails ? 'יש לשמור את פרטי השולחן לפני ההחלפה' : tables.length < 2 ? 'נדרש שולחן נוסף להחלפה' : 'החלפת שולחן'}>
                                        <span>
                                            <Button
                                                size="small"
                                                startIcon={<SwapHorizIcon />}
                                                disabled={tables.length < 2 || hasUnsavedTableDetails || isSaving}
                                                onClick={() => { setSwapTargetId(null); setSwapError(null); setSwapDialogOpen(true); }}
                                                sx={{ color: '#9A7833' }}
                                            >
                                                החלפה
                                            </Button>
                                        </span>
                                    </Tooltip>
                                    <Tooltip title="מחק שולחן">
                                        <IconButton
                                            size="small"
                                            onClick={() => setDeleteConfirmId(selectedTable.id)}
                                            sx={{ color: '#C04040', '&:hover': { background: 'rgba(192,64,64,0.1)' } }}
                                        >
                                            <DeleteOutlineIcon fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                    <IconButton size="small" onClick={() => setSelectedId(null)} sx={{ color: '#A08070' }}>
                                        <CloseIcon fontSize="small" />
                                    </IconButton>
                                </Box>
                            </Box>

                            <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {/* Label + Capacity row */}
                                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                                    <TextField
                                        label="מספר שולחן"
                                        type="number"
                                        value={editNum}
                                        onChange={e => setEditNum(e.target.value)}
                                        size="small"
                                        inputProps={{ min: 1, max: 2147483647, step: 1 }}
                                        error={isDuplicateEditTableNumber || (editNum !== '' && isEditTableNumberInvalid)}
                                        helperText={isDuplicateEditTableNumber ? 'מספר שולחן זה כבר קיים בסקיצה' : editNum !== '' && isEditTableNumberInvalid ? 'יש להזין מספר שלם וחיובי' : undefined}
                                        sx={{ flex: '1 1 120px' }}
                                    />
                                    <TextField
                                        label="שם השולחן (אופציונלי)"
                                        value={editLabel}
                                        onChange={e => setEditLabel(e.target.value)}
                                        size="small"
                                        sx={{ flex: '1 1 160px' }}
                                        inputProps={{ maxLength: 40 }}
                                    />

                                    {/* Capacity stepper */}
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Typography variant="body2" sx={{ color: '#A08070', whiteSpace: 'nowrap' }}>
                                            כיסאות:
                                        </Typography>
                                        <IconButton size="small" onClick={() => setEditCap(c => Math.max(1, c - 1))}>
                                            <RemoveCircleOutlineIcon sx={{ fontSize: 20, color: '#C9A84C' }} />
                                        </IconButton>
                                        <Typography sx={{ minWidth: 24, textAlign: 'center', fontWeight: 700, color: '#2C1810' }}>
                                            {editCap}
                                        </Typography>
                                        <IconButton size="small" onClick={() => setEditCap(c => Math.min(30, c + 1))}>
                                            <AddCircleOutlineIcon sx={{ fontSize: 20, color: '#C9A84C' }} />
                                        </IconButton>
                                    </Box>

                                    <Button
                                        variant="outlined"
                                        size="small"
                                        onClick={handleSaveDetails}
                                        disabled={isSaving || isEditTableNumberInvalid || isDuplicateEditTableNumber}
                                        sx={{ borderColor: 'rgba(201,168,76,0.5)', color: '#9A7833', fontWeight: 600 }}
                                    >
                                        שמור
                                    </Button>
                                </Box>

                                <ToggleButton
                                    value="closed"
                                    selected={selectedTable.is_closed}
                                    disabled={isSavingClosed}
                                    aria-label={selectedTable.is_closed ? 'בטל סגירת שולחן' : 'סמן שולחן כסגור'}
                                    onChange={() => { void handleClosedChange(!selectedTable.is_closed); }}
                                    sx={{
                                        alignSelf: 'flex-start',
                                        borderColor: 'rgba(46,139,87,0.45)',
                                        color: '#52705E',
                                        '&.Mui-selected': {
                                            color: '#1F6B42',
                                            backgroundColor: 'rgba(46,139,87,0.12)',
                                            borderColor: 'rgba(46,139,87,0.65)',
                                        },
                                        '&.Mui-selected:hover': { backgroundColor: 'rgba(46,139,87,0.18)' },
                                    }}
                                >
                                    <CheckCircleOutlineIcon sx={{ fontSize: 18, ml: 0.75 }} />
                                    {selectedTable.is_closed ? 'בטל סגירה' : 'סמן שולחן כסגור'}
                                </ToggleButton>

                                <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<RestaurantOutlinedIcon />}
                                    onClick={() => setMealDialogOpen(true)}
                                    sx={{ alignSelf: 'flex-start', borderColor: 'rgba(201,168,76,0.5)', color: '#9A7833', fontWeight: 600 }}
                                >
                                    סיכום מנות והערות
                                </Button>

                                <Divider sx={{ borderColor: 'rgba(201,168,76,0.15)' }} />

                                {/* Shape selector */}
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                                    <Typography variant="body2" sx={{ color: '#A08070', fontWeight: 600 }}>
                                        צורת השולחן:
                                    </Typography>
                                    <ToggleButtonGroup
                                        value={selectedTable.shape}
                                        exclusive
                                        onChange={handleShapeChange}
                                        size="small"
                                        sx={{
                                            '& .MuiToggleButton-root': {
                                                borderColor: 'rgba(201,168,76,0.35)',
                                                color: '#9A7833',
                                                gap: 0.5,
                                                px: 1.5,
                                                '&.Mui-selected': {
                                                    background: 'rgba(201,168,76,0.18)',
                                                    color: '#2C1810',
                                                    borderColor: 'rgba(201,168,76,0.6)',
                                                },
                                            },
                                        }}
                                    >
                                        <ToggleButton value="round">
                                            <RadioButtonUncheckedIcon sx={{ fontSize: 17 }} />
                                            <Typography variant="caption" sx={{ fontWeight: 600 }}>עגול</Typography>
                                        </ToggleButton>
                                        <ToggleButton value="square">
                                            <CropSquareIcon sx={{ fontSize: 17 }} />
                                            <Typography variant="caption" sx={{ fontWeight: 600 }}>מרובע</Typography>
                                        </ToggleButton>
                                        <ToggleButton value="rect">
                                            <TableRowsIcon sx={{ fontSize: 17 }} />
                                            <Typography variant="caption" sx={{ fontWeight: 600 }}>אבירים</Typography>
                                        </ToggleButton>
                                        <ToggleButton value="joined">
                                            <TableRowsIcon sx={{ fontSize: 17 }} />
                                            <Typography variant="caption" sx={{ fontWeight: 600 }}>מחובר</Typography>
                                        </ToggleButton>
                                    </ToggleButtonGroup>
                                </Box>

                                {/* Orientation toggle (rect only) */}
                                {selectedTable.shape === 'rect' && (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                        <Typography variant="body2" sx={{ color: '#A08070', fontWeight: 600 }}>
                                            כיוון:
                                        </Typography>
                                        <ToggleButtonGroup
                                            value={selectedTable.orientation ?? 'h'}
                                            exclusive
                                            onChange={handleOrientationChange}
                                            size="small"
                                            sx={{
                                                '& .MuiToggleButton-root': {
                                                    borderColor: 'rgba(201,168,76,0.35)',
                                                    color: '#9A7833',
                                                    gap: 0.5,
                                                    px: 1.5,
                                                    '&.Mui-selected': {
                                                        background: 'rgba(201,168,76,0.18)',
                                                        color: '#2C1810',
                                                        borderColor: 'rgba(201,168,76,0.6)',
                                                    },
                                                },
                                            }}
                                        >
                                            <ToggleButton value="h">
                                                <SwapHorizIcon sx={{ fontSize: 17 }} />
                                                <Typography variant="caption" sx={{ fontWeight: 600 }}>רוחב</Typography>
                                            </ToggleButton>
                                            <ToggleButton value="v">
                                                <SwapHorizIcon sx={{ fontSize: 17, transform: 'rotate(90deg)' }} />
                                                <Typography variant="caption" sx={{ fontWeight: 600 }}>אורך</Typography>
                                            </ToggleButton>
                                        </ToggleButtonGroup>
                                    </Box>
                                )}
                                <Box>
                                    <Typography variant="body2" sx={{ color: '#A08070', mb: 1, fontWeight: 600 }}>
                                        מוזמנים ({selectedTable.guests.reduce((s, g) => s + getEffectivePartySize(g), 0)}/{selectedTable.capacity})
                                    </Typography>

                                    {selectedTable.guests.length === 0 ? (
                                        <Typography variant="caption" sx={{ color: '#B8A898', fontStyle: 'italic' }}>
                                            אין מוזמנים בשולחן זה עדיין
                                        </Typography>
                                    ) : (
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                                            {selectedTable.guests.map(g => (
                                                <Chip
                                                    key={g.id}
                                                    label={(() => {
                                                        const plus = getEffectivePlusCount(g);
                                                        if (getEffectivePartySize(g) === 0) return `${g.full_name} (לא מגיע)`;
                                                        return plus > 0 ? `${g.full_name} (+${plus})` : g.full_name;
                                                    })()}
                                                    size="small"
                                                    onDelete={() => handleUnassignGuest(g.id)}
                                                    sx={{
                                                        fontWeight: 500,
                                                        ...getGuestChipStyle(g.rsvp_status),
                                                    }}
                                                />
                                            ))}
                                        </Box>
                                    )}
                                </Box>

                                {/* Add guest autocompletes */}
                                {selectedTable.guests.reduce((s, g) => s + getEffectivePartySize(g), 0) < selectedTable.capacity && (
                                    <>
                                        {(unassigned.length > 0 || selectedGuestGroup) && (
                                            <Autocomplete<SeatingGuestGroup>
                                                options={guestGroups}
                                                value={selectedGuestGroup}
                                                onChange={(_, group) => handleGuestGroupChange(group)}
                                                getOptionLabel={group => group.name}
                                                isOptionEqualToValue={(option, value) => option.id === value.id}
                                                size="small"
                                                disabled={isSaving}
                                                clearText="כל הקבוצות"
                                                openText="הצג קבוצות"
                                                closeText="סגור קבוצות"
                                                noOptionsText="לא נמצאו קבוצות"
                                                sx={{ width: '100%', maxWidth: { sm: 380 } }}
                                                renderInput={params => (
                                                    <TextField {...params} label="קבוצה" placeholder="כל הקבוצות" />
                                                )}
                                            />
                                        )}
                                        {filteredUnassignedGuests.length === 0 && selectedGuestGroup && (
                                            <Typography variant="body2" role="status" sx={{ color: '#A08070', overflowWrap: 'anywhere' }}>
                                                אין מוזמנים פנויים לשיבוץ בקבוצה {selectedGuestGroup.name}
                                            </Typography>
                                        )}
                                        {unassigned.some(guest => guest.rsvp_status === 'COMING') && (
                                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                                                <Autocomplete<UnassignedGuest>
                                                    options={confirmedUnassignedGuests}
                                                    getOptionLabel={getGuestOptionLabel}
                                                    isOptionEqualToValue={(option, value) => option.id === value.id}
                                                    value={confirmedGuestToAdd}
                                                    onChange={(_, guest) => {
                                                        setConfirmedGuestToAdd(guest);
                                                        setGuestToAdd(null);
                                                    }}
                                                    disabled={isSaving}
                                                    size="small"
                                                    sx={{ flex: '1 1 0', minWidth: 0 }}
                                                    renderInput={params => (
                                                        <TextField
                                                            {...params}
                                                            label="הוסף מוזמן מאושר"
                                                            placeholder="חיפוש לפי שם…"
                                                        />
                                                    )}
                                                    noOptionsText={selectedGuestGroup ? 'אין מוזמנים מאושרים פנויים בקבוצה זו' : 'אין מוזמנים מאושרים ללא שולחן'}
                                                />

                                                <Button
                                                    variant="contained"
                                                    size="small"
                                                    onClick={() => handleAssignGuest(confirmedGuestToAdd)}
                                                    disabled={!confirmedGuestToAdd || isSaving}
                                                    sx={{
                                                        minWidth: 70,
                                                        height: 40,
                                                        flexShrink: 0,
                                                        background: 'linear-gradient(135deg, #6CBF7D, #4CAF50)',
                                                        color: '#fff',
                                                        fontWeight: 700,
                                                        '&:hover': {
                                                            background: 'linear-gradient(135deg, #74C986, #43A047)',
                                                        },
                                                        '&:disabled': {
                                                            background: 'rgba(76,175,80,0.2)',
                                                            color: '#A5A5A5',
                                                        },
                                                    }}
                                                >
                                                    שבץ
                                                </Button>
                                                {selectedGuestGroup && confirmedUnassignedGuests.length > 0 && (
                                                    <Button
                                                        variant="outlined"
                                                        size="small"
                                                        onClick={() => handleAssignGuestGroup(confirmedUnassignedGuests)}
                                                        disabled={isSaving}
                                                        startIcon={<PeopleOutlineIcon />}
                                                        sx={{ height: 40, flexShrink: 0, borderColor: 'rgba(76,175,80,0.5)', color: '#2E7D32', fontWeight: 700 }}
                                                    >
                                                        שבץ קבוצה
                                                    </Button>
                                                )}
                                            </Box>
                                        )}
                                        {unassigned.length > 0 && (
                                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                                                <Autocomplete<UnassignedGuest>
                                                    options={filteredUnassignedGuests}
                                                    getOptionLabel={getGuestOptionLabel}
                                                    isOptionEqualToValue={(option, value) => option.id === value.id}
                                                    value={guestToAdd}
                                                    onChange={(_, guest) => {
                                                        setGuestToAdd(guest);
                                                        setConfirmedGuestToAdd(null);
                                                    }}
                                                    disabled={isSaving}
                                                    size="small"
                                                    sx={{ flex: '1 1 0', minWidth: 0 }}
                                                    renderInput={params => (
                                                        <TextField
                                                            {...params}
                                                            label="הוסף מוזמן מכל הסטטוסים"
                                                            placeholder="חיפוש לפי שם…"
                                                        />
                                                    )}
                                                    noOptionsText={selectedGuestGroup ? 'אין מוזמנים פנויים בקבוצה זו' : 'לא נמצאו אורחים ללא שולחן'}
                                                />

                                                <Button
                                                    variant="contained"
                                                    size="small"
                                                    onClick={() => handleAssignGuest(guestToAdd)}
                                                    disabled={!guestToAdd || isSaving}
                                                    sx={{
                                                        minWidth: 70,
                                                        height: 40,
                                                        flexShrink: 0,
                                                        background: 'linear-gradient(135deg, #E0C97A, #C9A84C)',
                                                        color: '#2C1810',
                                                        fontWeight: 700,
                                                        '&:hover': {
                                                            background: 'linear-gradient(135deg, #E8D490, #D4A855)',
                                                        },
                                                        '&:disabled': {
                                                            background: 'rgba(201,168,76,0.25)',
                                                            color: '#B0A090',
                                                        },
                                                    }}
                                                >
                                                    שבץ
                                                </Button>
                                                {selectedGuestGroup && filteredUnassignedGuests.length > 0 && (
                                                    <Button
                                                        variant="outlined"
                                                        size="small"
                                                        onClick={() => handleAssignGuestGroup(filteredUnassignedGuests)}
                                                        disabled={isSaving}
                                                        startIcon={<PeopleOutlineIcon />}
                                                        sx={{ height: 40, flexShrink: 0, borderColor: 'rgba(201,168,76,0.6)', color: '#9A7833', fontWeight: 700 }}
                                                    >
                                                        שבץ קבוצה
                                                    </Button>
                                                )}
                                            </Box>
                                        )}

                                        {unassigned.length === 0 && !selectedGuestGroup && (
                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: '#B8A898',
                                                    fontStyle: 'italic',
                                                }}
                                            >
                                                כל המוזמנים שובצו לשולחן 🎉
                                            </Typography>
                                        )}
                                    </>
                                )}
                            </Box>
                        </Box>
                    </motion.div>
                )}
            </AnimatePresence>

            <Dialog open={elementDialogOpen} onClose={() => { if (!isSavingElements) setElementDialogOpen(false); }} fullWidth maxWidth="xs" dir="rtl">
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700 }}>
                    {elementEditId ? 'עריכת אלמנט' : 'הוספת אלמנט למפה'}
                </DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
                    <TextField autoFocus label="שם האלמנט" placeholder="למשל: בר" value={elementName} onChange={event => setElementName(event.target.value)} inputProps={{ maxLength: 40 }} fullWidth />
                    <Box>
                        <Typography variant="body2" sx={{ mb: 0.5 }}>צורה</Typography>
                        <ToggleButtonGroup exclusive fullWidth value={elementShape} onChange={(_, shape: 'square' | 'rect' | null) => { if (shape) setElementShape(shape); }} size="small" aria-label="צורת האלמנט">
                            <ToggleButton value="square"><CropSquareIcon fontSize="small" sx={{ ml: 0.75 }} />ריבוע</ToggleButton>
                            <ToggleButton value="rect"><TableRowsIcon fontSize="small" sx={{ ml: 0.75 }} />מלבן</ToggleButton>
                        </ToggleButtonGroup>
                    </Box>
                    <TextField label="זווית במעלות" type="number" value={elementAngle} onChange={event => setElementAngle(event.target.value)} inputProps={{ step: 1 }} fullWidth />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
                    <Box>{elementEditId && <Button color="error" startIcon={<DeleteOutlineIcon />} disabled={isSavingElements} onClick={() => void handleDeleteElement()}>מחיקה</Button>}</Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button disabled={isSavingElements} onClick={() => setElementDialogOpen(false)}>ביטול</Button>
                        <Button variant="contained" disabled={isSavingElements || !elementName.trim() || !elementAngle.trim() || !Number.isFinite(Number(elementAngle))} onClick={() => void handleSaveElement()}>
                            {isSavingElements ? 'שומר...' : 'שמירה'}
                        </Button>
                    </Box>
                </DialogActions>
            </Dialog>

            <Dialog
                open={swapDialogOpen && Boolean(selectedTable)}
                onClose={() => { if (!isSwapping) setSwapDialogOpen(false); }}
                maxWidth="md"
                fullWidth
                dir="rtl"
            >
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700 }}>
                    החלפת שולחנות
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        שמות השולחנות והמוזמנים יתחלפו. מספרי השולחנות, צורתם ומספר הכיסאות יישארו ללא שינוי.
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                        {[selectedTable, swapTarget].map((table, index) => (
                            <Box key={index} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 2, minWidth: 0 }}>
                                <Typography variant="overline" color="text.secondary">
                                    {index === 0 ? 'השולחן הנבחר' : 'שולחן להחלפה'}
                                </Typography>
                                {index === 1 && (
                                    <Autocomplete
                                        options={tables.filter(option => option.id !== selectedId)}
                                        value={swapTarget}
                                        onChange={(_, value) => { setSwapTargetId(value?.id ?? null); setSwapError(null); }}
                                        getOptionLabel={option => `שולחן ${option.table_number}${option.label ? ` - ${option.label}` : ''}`}
                                        isOptionEqualToValue={(option, value) => option.id === value.id}
                                        renderInput={params => <TextField {...params} label="בחירת שולחן" size="small" />}
                                        disabled={isSwapping}
                                        sx={{ mb: 1.5 }}
                                    />
                                )}
                                {table ? <>
                                    <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                                        שולחן {table.table_number}{table.label ? ` - ${table.label}` : ''}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        {index === 0 ? selectedCount : targetCount} אנשים / {table.capacity} כיסאות
                                    </Typography>
                                    <Divider />
                                    <Box component="ul" sx={{ maxHeight: 220, overflowY: 'auto', my: 1, paddingInlineStart: 2.5 }}>
                                        {table.guests.map(guest => {
                                            const count = getEffectivePartySize(guest);
                                            return <li key={guest.id}>
                                                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                                                    {guest.full_name}{count === 0 ? ' (לא מגיע)' : count > 1 ? ` (+${count - 1})` : ''}
                                                </Typography>
                                            </li>;
                                        })}
                                    </Box>
                                    {table.guests.length === 0 && <Typography variant="body2" color="text.secondary">אין מוזמנים בשולחן</Typography>}
                                </> : <Typography variant="body2" color="text.secondary">טרם נבחר שולחן</Typography>}
                            </Box>
                        ))}
                    </Box>
                    {selectedOverflow && <Alert severity="warning" sx={{ mt: 2 }}>לשולחן {selectedTable?.table_number} יש {selectedTable?.capacity} כיסאות, אך בשולחן השני יש {targetCount} אנשים.</Alert>}
                    {targetOverflow && <Alert severity="warning" sx={{ mt: 2 }}>לשולחן {swapTarget?.table_number} יש {swapTarget?.capacity} כיסאות, אך בשולחן הנבחר יש {selectedCount} אנשים.</Alert>}
                    {swapError && <Alert severity="error" sx={{ mt: 2 }}>{swapError}</Alert>}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button disabled={isSwapping} onClick={() => setSwapDialogOpen(false)}>ביטול</Button>
                    <Button variant="contained" startIcon={<SwapHorizIcon />} disabled={!swapTarget || selectedOverflow || targetOverflow || isSwapping} onClick={() => void handleSwapTables()}>
                        {isSwapping ? 'מחליף...' : 'אישור החלפה'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={unassignedListType !== null}
                onClose={() => setUnassignedListType(null)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700 }}>
                    {unassignedListType === 'confirmed' ? 'אורחים שאישרו וטרם שובצו' : 'אורחים ללא שולחן'}
                </DialogTitle>
                <DialogContent>
                    <Typography variant="caption" sx={{ display: 'block', color: '#8A7565', mb: 1, mt: 0.5 }}>
                        {unassignedListGuests.length} אורחים · {unassignedListPeopleCount} אנשים
                    </Typography>
                    {unassignedListGuests.length === 0 ? (
                        <Typography variant="body2" sx={{ color: '#A08070', fontStyle: 'italic' }}>
                            אין אורחים להצגה כרגע.
                        </Typography>
                    ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8 }}>
                            {unassignedListGuests.map(guest => (
                                <Box
                                    key={guest.id}
                                    sx={{
                                        border: '1px solid rgba(201,168,76,0.2)',
                                        borderRadius: 2,
                                        px: 1.2,
                                        py: 0.85,
                                        background: 'rgba(255,255,255,0.72)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 1,
                                    }}
                                >
                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography sx={{ color: '#2C1810', fontWeight: 700, lineHeight: 1.2 }}>
                                            {guest.full_name}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: '#8E7460' }}>
                                            {guest.group_name || 'ללא קבוצה'}{guest.side ? ` · ${guest.side}` : ''}
                                        </Typography>
                                    </Box>
                                    <Chip
                                        size="small"
                                        label={`${getEffectivePartySize(guest)} אנשים`}
                                        sx={{ flexShrink: 0, bgcolor: 'rgba(154,120,51,0.12)', color: '#7A5C1E', fontWeight: 700 }}
                                    />
                                </Box>
                            ))}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setUnassignedListType(null)} sx={{ color: '#A08070' }}>
                        סגירה
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={mealDialogOpen && Boolean(selectedTable)} onClose={() => setMealDialogOpen(false)} fullWidth maxWidth="xs">
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700, color: '#2C1810' }}>
                    סיכום מנות - שולחן {selectedTable?.table_number}
                </DialogTitle>
                <DialogContent>
                    {loadingMeals ? <CircularProgress size={24} /> : mealError ? <Alert severity="error">{mealError}</Alert> : <>
                    <Typography>{mealSummary.regular} מנות רגילות</Typography>
                    <Typography>{mealSummary.vegetarian} מנות צמחוניות</Typography>
                    <Typography>{mealSummary.vegan} מנות טבעוניות</Typography>
                    <Typography sx={{ mt: 2, fontWeight: 700 }}>הערות:</Typography>
                    {mealSummary.notes.length > 0 ? (
                        <Box component="ul" sx={{ my: 1, paddingInlineStart: 3, overflowWrap: 'anywhere' }}>
                            {mealSummary.notes.map((note, index) => <li key={index}>{note}</li>)}
                        </Box>
                    ) : <Typography color="text.secondary">אין הערות</Typography>}
                    </>}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setMealDialogOpen(false)}>סגור</Button>
                </DialogActions>
            </Dialog>

            {/* ── Add Table Dialog ─────────────────────────────── */}
            <Dialog
                open={addDialogOpen}
                onClose={() => setAddDialogOpen(false)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        background: 'linear-gradient(145deg, #FDFAF3, #F5EDD9)',
                        border: '1.5px solid rgba(201,168,76,0.25)',
                    },
                }}
            >
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700, color: '#2C1810' }}>
                    הוספת שולחן חדש
                </DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
                    <TextField
                        label="מספר שולחן"
                        type="number"
                        value={newNum}
                        onChange={e => setNewNum(e.target.value)}
                        size="small"
                        inputProps={{ min: 1, max: 2147483647, step: 1 }}
                        error={isDuplicateTableNumber || (newNum !== '' && isNewTableNumberInvalid)}
                        helperText={isDuplicateTableNumber ? 'מספר שולחן זה כבר קיים בסקיצה' : newNum !== '' && isNewTableNumberInvalid ? 'יש להזין מספר שלם וחיובי' : undefined}
                        fullWidth
                        autoFocus
                    />
                    <TextField
                        label="שם השולחן (אופציונלי)"
                        value={newLabel}
                        onChange={e => setNewLabel(e.target.value)}
                        size="small"
                        fullWidth
                        placeholder="לדוגמה: שולחן חתן"
                        inputProps={{ maxLength: 40 }}
                    />
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="body2" sx={{ color: '#A08070' }}>מספר כיסאות:</Typography>
                        <IconButton size="small" onClick={() => setNewCap(c => Math.max(1, c - 1))}>
                            <RemoveCircleOutlineIcon sx={{ fontSize: 20, color: '#C9A84C' }} />
                        </IconButton>
                        <Typography sx={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{newCap}</Typography>
                        <IconButton size="small" onClick={() => setNewCap(c => Math.min(30, c + 1))}>
                            <AddCircleOutlineIcon sx={{ fontSize: 20, color: '#C9A84C' }} />
                        </IconButton>
                    </Box>

                    {/* Shape selector */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ color: '#A08070' }}>צורת השולחן:</Typography>
                        <ToggleButtonGroup
                            value={newShape}
                            exclusive
                            onChange={(_e, v) => v && handleNewShapeChange(v)}
                            size="small"
                            sx={{
                                '& .MuiToggleButton-root': {
                                    borderColor: 'rgba(201,168,76,0.35)', color: '#9A7833', gap: 0.5, px: 1.5,
                                    '&.Mui-selected': {
                                        background: 'rgba(201,168,76,0.18)', color: '#2C1810',
                                        borderColor: 'rgba(201,168,76,0.6)',
                                    },
                                },
                            }}
                        >
                            <ToggleButton value="round">
                                <RadioButtonUncheckedIcon sx={{ fontSize: 17 }} />
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>עגול</Typography>
                            </ToggleButton>
                            <ToggleButton value="square">
                                <CropSquareIcon sx={{ fontSize: 17 }} />
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>מרובע</Typography>
                            </ToggleButton>
                            <ToggleButton value="rect">
                                <TableRowsIcon sx={{ fontSize: 17 }} />
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>אבירים</Typography>
                            </ToggleButton>
                            <ToggleButton value="joined">
                                <TableRowsIcon sx={{ fontSize: 17 }} />
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>מחובר</Typography>
                            </ToggleButton>
                        </ToggleButtonGroup>
                    </Box>

                    {/* Orientation (only for rect) */}
                    {newShape === 'rect' && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Typography variant="body2" sx={{ color: '#A08070' }}>כיוון:</Typography>
                            <ToggleButtonGroup
                                value={newOrientation}
                                exclusive
                                onChange={(_e, v) => v && setNewOrientation(v)}
                                size="small"
                                sx={{
                                    '& .MuiToggleButton-root': {
                                        borderColor: 'rgba(201,168,76,0.35)', color: '#9A7833', gap: 0.5, px: 1.5,
                                        '&.Mui-selected': {
                                            background: 'rgba(201,168,76,0.18)', color: '#2C1810',
                                            borderColor: 'rgba(201,168,76,0.6)',
                                        },
                                    },
                                }}
                            >
                                <ToggleButton value="h">
                                    <SwapHorizIcon sx={{ fontSize: 17 }} />
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>רוחב</Typography>
                                </ToggleButton>
                                <ToggleButton value="v">
                                    <SwapHorizIcon sx={{ fontSize: 17, transform: 'rotate(90deg)' }} />
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>אורך</Typography>
                                </ToggleButton>
                            </ToggleButtonGroup>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
                    <Button onClick={() => setAddDialogOpen(false)} sx={{ color: '#A08070' }}>
                        ביטול
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleAddTable}
                        disabled={isNewTableNumberInvalid || isDuplicateTableNumber || isSaving}
                        sx={{
                            background: 'linear-gradient(135deg, #E0C97A, #C9A84C)',
                            color: '#2C1810',
                            fontWeight: 700,
                            '&:hover': { background: 'linear-gradient(135deg, #E8D490, #D4A855)' },
                            '&:disabled': { background: 'rgba(201,168,76,0.25)', color: '#B0A090' },
                        }}
                    >
                        {isSaving ? <CircularProgress size={18} sx={{ color: '#9A7833' }} /> : 'הוסף שולחן'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ── Delete Confirm Dialog ────────────────────────── */}
            <Dialog
                open={deleteConfirmId !== null}
                onClose={() => setDeleteConfirmId(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: { borderRadius: 3, background: 'linear-gradient(145deg, #FDFAF3, #F5EDD9)' },
                }}
            >
                <DialogTitle sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700, color: '#2C1810' }}>
                    מחיקת שולחן
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ color: '#4A3C30' }}>
                        האם למחוק שולחן זה? כל המוזמנים שישובצו אליו יוסרו ויוחזרו לרשימת הממתינים.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
                    <Button onClick={() => setDeleteConfirmId(null)} sx={{ color: '#A08070' }}>
                        ביטול
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleDeleteTable}
                        disabled={isSaving}
                        sx={{ background: '#C04040', color: '#fff', fontWeight: 700, '&:hover': { background: '#A03030' } }}
                    >
                        {isSaving ? <CircularProgress size={18} sx={{ color: '#fff' }} /> : 'מחק'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

// ─── Utility ─────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, v));
}

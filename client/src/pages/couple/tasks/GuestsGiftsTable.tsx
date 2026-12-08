import { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    InputAdornment,
    MenuItem,
    Radio,
    RadioGroup,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TableSortLabel,
    TextField,
    Typography,
    IconButton,
    Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { TablePagination } from '@mui/material';
import { ManagedGuest } from '../../../types/domain';
import { exportGuestGiftsToExcel, GIFT_RSVP_LABELS, type GiftExportSide } from '../../../utils/exportGuestGiftsToExcel';

function buildWhatsAppChatUrl(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    const normalizedPhone = digits.startsWith('0') ? `972${digits.slice(1)}` : digits;
    return `https://wa.me/${normalizedPhone}`;
}

function fmt(n: number) {
    return `₪${Number(n).toLocaleString('he-IL', { maximumFractionDigits: 0 })}`;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function GiftSaveIndicator({ status }: { status: SaveStatus }) {
    if (status === 'idle') return <Box component="span" sx={{ width: 18, flexShrink: 0 }} />;

    const title = status === 'saving' ? 'שומר' : status === 'saved' ? 'נשמר' : 'השמירה נכשלה';
    const icon = status === 'saving'
        ? <CircularProgress size={14} />
        : status === 'saved'
            ? <CheckCircleOutlineIcon fontSize="small" color="success" />
            : <ErrorOutlineIcon fontSize="small" color="error" />;

    return (
        <Tooltip title={title} arrow>
            <Box component="span" aria-label={title} sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, flexShrink: 0 }}>
                {icon}
            </Box>
        </Tooltip>
    );
}

function GiftAmountCell({
    guest,
    onUpdateGiftAmount,
}: {
    guest: ManagedGuest;
    onUpdateGiftAmount: (guestId: string, amount: number | null) => Promise<void>;
}) {
    const [value, setValue] = useState<string>(guest.gift_amount != null ? String(guest.gift_amount) : '');
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

    useEffect(() => {
        setValue(guest.gift_amount != null ? String(guest.gift_amount) : '');
    }, [guest.gift_amount]);

    async function commit() {
        const trimmed = value.trim();
        const parsed = trimmed === '' ? null : Number(trimmed);

        if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
            setValue(guest.gift_amount != null ? String(guest.gift_amount) : '');
            setSaveStatus('error');
            return;
        }
        if (parsed === (guest.gift_amount ?? null)) {
            setSaveStatus('idle');
            return;
        }

        setSaveStatus('saving');
        try {
            await onUpdateGiftAmount(guest.id, parsed);
            setSaveStatus('saved');
        } catch {
            setValue(guest.gift_amount != null ? String(guest.gift_amount) : '');
            setSaveStatus('error');
        }
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, width: 138, mx: 'auto' }}>
            <TextField
                size="small"
                type="number"
                value={value}
                disabled={saveStatus === 'saving'}
                onChange={(e) => {
                    setValue(e.target.value);
                    setSaveStatus('idle');
                }}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                placeholder="—"
                inputProps={{ min: 0, style: { textAlign: 'center' } }}
                sx={{ flex: 1, minWidth: 0 }}
                InputProps={{ startAdornment: <InputAdornment position="start">₪</InputAdornment> }}
            />
            <GiftSaveIndicator status={saveStatus} />
        </Box>
    );
}

type SortDirection = 'asc' | 'desc';
type SortField = 'name' | 'gift';
type GiftKind = 'מזומן' | "צ'ק" | 'ביט' | 'פייבוקס' | 'העברה בנקאית' | 'אחר';

const GIFT_KIND_OPTIONS: GiftKind[] = ['מזומן', "צ'ק", 'ביט', 'פייבוקס', 'העברה בנקאית', 'אחר'];

interface Props {
    guests: ManagedGuest[];
    onUpdateGiftAmount: (guestId: string, amount: number | null) => Promise<void>;
    onUpdateGiftKind: (guestId: string, kind: string | null) => Promise<void>;
    onUpdateGiftNotes: (guestId: string, notes: string | null) => Promise<void>;
    savingGiftNotes: boolean;
}

const PAGINATION_ROWS = [10, 25, 50];

function GiftKindCell({
    guest,
    onUpdateGiftKind,
}: {
    guest: ManagedGuest;
    onUpdateGiftKind: (guestId: string, kind: string | null) => Promise<void>;
}) {
    const [value, setValue] = useState(guest.gift_kind ?? '');
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
    const knownOptions = useMemo(() => new Set(GIFT_KIND_OPTIONS), []);
    const hasCustomValue = value !== '' && !knownOptions.has(value as GiftKind);

    useEffect(() => {
        setValue(guest.gift_kind ?? '');
    }, [guest.gift_kind]);

    async function handleChange(nextValue: string) {
        if (nextValue === value) return;

        const previous = value;
        setValue(nextValue);
        setSaveStatus('saving');

        try {
            await onUpdateGiftKind(guest.id, nextValue || null);
            setSaveStatus('saved');
        } catch {
            setValue(previous);
            setSaveStatus('error');
        }
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 178 }}>
            <TextField
                size="small"
                select
                value={value}
                disabled={saveStatus === 'saving'}
                onChange={(e) => {
                    void handleChange(e.target.value);
                }}
                sx={{
                    width: '100%',
                    flex: 1,
                    minWidth: 0,
                    '& .MuiOutlinedInput-root': {
                        borderRadius: 2,
                        backgroundColor: '#FFFDF8',
                    },
                }}
            >
                <MenuItem value="">—</MenuItem>
                {hasCustomValue ? <MenuItem value={value}>{value}</MenuItem> : null}
                {GIFT_KIND_OPTIONS.map((option) => (
                    <MenuItem key={option} value={option}>
                        {option}
                    </MenuItem>
                ))}
            </TextField>
            <GiftSaveIndicator status={saveStatus} />
        </Box>
    );
}

function GiftNotesCell({ guest, onUpdateGiftNotes }: {
    guest: ManagedGuest;
    onUpdateGiftNotes: (guestId: string, notes: string | null) => Promise<void>;
}) {
    const [value, setValue] = useState(guest.gift_notes ?? '');
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

    useEffect(() => {
        setValue(guest.gift_notes ?? '');
    }, [guest.gift_notes]);

    async function commit() {
        const notes = value.trim() ? value : null;
        if (notes === (guest.gift_notes ?? null)) return;
        setSaveStatus('saving');
        try {
            await onUpdateGiftNotes(guest.id, notes);
            setSaveStatus('saved');
        } catch {
            setSaveStatus('error');
        }
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 200 }}>
            <TextField
                size="small"
                multiline
                maxRows={3}
                value={value}
                disabled={saveStatus === 'saving'}
                onChange={(event) => { setValue(event.target.value); setSaveStatus('idle'); }}
                onBlur={() => void commit()}
                placeholder="הוספת הערה"
                error={saveStatus === 'error'}
                helperText={saveStatus === 'error' ? 'השמירה נכשלה, נסו שוב' : undefined}
                inputProps={{ 'aria-label': `הערות עבור ${guest.first_name} ${guest.last_name}` }}
                sx={{ flex: 1, minWidth: 0 }}
            />
            <GiftSaveIndicator status={saveStatus} />
        </Box>
    );
}

export default function GuestGiftsTable({ guests, onUpdateGiftAmount, onUpdateGiftKind, onUpdateGiftNotes, savingGiftNotes }: Props) {
    const [search, setSearch] = useState('');
    const [selectedGiftKind, setSelectedGiftKind] = useState<string | null>(null);
    const [sortField, setSortField] = useState<SortField>('name');
    const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(PAGINATION_ROWS[0]);
    const [exportOpen, setExportOpen] = useState(false);
    const [exportSide, setExportSide] = useState<GiftExportSide>('all');
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(false);

    useEffect(() => {
        setPage(0);
    }, [search, sortField, sortDirection]);

    const totalGifts = useMemo(
        () =>
            guests.reduce(
                (sum, g) => sum + Number(g.gift_amount ?? 0),
                0
            ),
        [guests]
    );

    const giftsSummary = useMemo(() => {
        const summary = guests.reduce<Record<string, number>>((acc, guest) => {
            if (!guest.gift_amount) return acc;

            const kind = guest.gift_kind;
            if (!kind) return acc;

            acc[kind] = (acc[kind] || 0) + Number(guest.gift_amount);

            return acc;
        }, {});

        return Object.entries(summary).filter(([, amount]) => amount > 0);
    }, [guests]);

    const selectedKindGuests = useMemo(
        () => selectedGiftKind
            ? guests
                .filter((guest) => guest.gift_kind === selectedGiftKind && Number(guest.gift_amount ?? 0) > 0)
                .sort((a, b) => `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim().localeCompare(`${b.first_name ?? ''} ${b.last_name ?? ''}`.trim(), 'he'))
            : [],
        [guests, selectedGiftKind]
    );
    const selectedKindTotal = selectedKindGuests.reduce((sum, guest) => sum + Number(guest.gift_amount ?? 0), 0);

    const filteredSortedGuests = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = q
            ? guests.filter((g) =>
                `${g.first_name ?? ''} ${g.last_name ?? ''}`.toLowerCase().includes(q) ||
                g.phone.includes(q)
            )
            : guests;

        return [...filtered].sort((a, b) => {
            const cmp = sortField === 'gift'
                ? Number(a.gift_amount ?? 0) - Number(b.gift_amount ?? 0)
                : `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim().localeCompare(`${b.first_name ?? ''} ${b.last_name ?? ''}`.trim(), 'he');
            return sortDirection === 'asc' ? cmp : -cmp;
        });
    }, [guests, search, sortField, sortDirection]);

    const paginatedGuests = useMemo(
        () => filteredSortedGuests.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredSortedGuests, page, rowsPerPage]
    );

    function toggleSort(field: SortField) {
        if (field !== sortField) {
            setSortField(field);
            setSortDirection('asc');
            return;
        }
        setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    }

    async function handleExport() {
        setExporting(true);
        setExportError(false);
        try {
            await exportGuestGiftsToExcel(filteredSortedGuests, exportSide);
            setExportOpen(false);
        } catch {
            setExportError(true);
        } finally {
            setExporting(false);
        }
    }

    return (
        <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6" sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontWeight: 700 }}>
                    מתנות מהאורחים
                </Typography>
                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 1,
                        justifyContent: 'flex-start',
                        alignItems: 'center',
                    }}
                >
                    {giftsSummary.map(([kind, amount]) => (
                        <Chip
                            key={kind}
                            label={`${kind}: ${fmt(amount)}`}
                            clickable
                            onClick={() => setSelectedGiftKind(kind)}
                            aria-label={`הצגת האורחים ששילמו ב${kind}, ${fmt(amount)}`}
                            sx={{
                                fontWeight: 700,
                                bgcolor: 'rgba(201,168,76,0.12)',
                                color: '#6E5424',
                                cursor: 'pointer',
                            }}
                        />
                    ))}

                    <Chip
                        label={`סה"כ כולל: ${fmt(totalGifts)}`}
                        sx={{
                            fontWeight: 800,
                            bgcolor: '#9A7833',
                            color: '#fff',
                        }}
                    />
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadOutlinedIcon />}
                        disabled={filteredSortedGuests.length === 0}
                        onClick={() => {
                            setExportSide('all');
                            setExportError(false);
                            setExportOpen(true);
                        }}
                    >
                        ייצוא לאקסל
                    </Button>
                </Box>
            </Box>

            <TextField
                size="small"
                fullWidth
                placeholder="חיפוש אורח לפי שם / טלפון"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ mb: 1.5 }}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon sx={{ color: '#A08070', fontSize: 20 }} />
                        </InputAdornment>
                    ),
                    endAdornment: search ? (
                        <InputAdornment position="end">
                            <IconButton size="small" onClick={() => setSearch('')} edge="end">
                                <CloseIcon sx={{ fontSize: 16, color: '#A08070' }} />
                            </IconButton>
                        </InputAdornment>
                    ) : undefined,
                }}
            />

            {guests.length === 0 ? (
                <Typography variant="body2" sx={{ color: 'text.secondary', py: 3, textAlign: 'center' }}>
                    עדיין אין אורחים.
                </Typography>
            ) : filteredSortedGuests.length === 0 ? (
                <Typography variant="body2" sx={{ color: 'text.secondary', py: 3, textAlign: 'center' }}>
                    לא נמצאו אורחים התואמים לחיפוש.
                </Typography>
            ) : (
                <TableContainer
                    sx={{
                        borderRadius: 1,
                        border: '1px solid rgba(201,168,76,0.18)',
                        boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
                        maxHeight: 480,
                        overflowY: 'auto',
                    }}
                >
                    <Table size="small" stickyHeader>
                        <TableHead>
                            <TableRow sx={{ bgcolor: 'rgba(201,168,76,0.08)' }}>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>
                                    <TableSortLabel
                                        active={sortField === 'name'}
                                        direction={sortDirection}
                                        onClick={() => toggleSort('name')}
                                        sx={{
                                            '& .MuiTableSortLabel-icon': { color: '#9A7833 !important' },
                                        }}
                                    >
                                        שם אורח
                                    </TableSortLabel>
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>טלפון</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>צד</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>קבוצה</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>סטטוס הגעה</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }} align="center">מס' אורחים</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }} align="center">
                                    <TableSortLabel
                                        active={sortField === 'gift'}
                                        direction={sortDirection}
                                        onClick={() => toggleSort('gift')}
                                        sx={{ '& .MuiTableSortLabel-icon': { color: '#9A7833 !important' } }}
                                    >
                                        סכום מתנה
                                    </TableSortLabel>
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }} align="center">סוג תשלום</TableCell>
                                <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>הערות</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedGuests.map((guest) => (
                                <TableRow key={guest.id} hover>
                                    <TableCell sx={{ fontWeight: 600 }}>{guest.first_name} {guest.last_name}</TableCell>
                                    <TableCell>
                                        <Tooltip title={`שליחת WhatsApp ל${guest.first_name}`} arrow placement="top">
                                            <Box
                                                component="a"
                                                href={buildWhatsAppChatUrl(guest.phone)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                                sx={{
                                                    color: '#1f9f51',
                                                    textDecoration: 'none',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    '&:hover': { textDecoration: 'underline' },
                                                }}
                                            >
                                                {guest.phone}
                                            </Box>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                        {guest.side ? <Chip size="small" label={guest.side} sx={{ height: 20, fontSize: '0.68rem' }} /> : '—'}
                                    </TableCell>
                                    <TableCell>{guest.group_name || '—'}</TableCell>
                                    <TableCell>
                                        <Chip
                                            size="small"
                                            label={GIFT_RSVP_LABELS[guest.rsvp_status]}
                                            color={guest.rsvp_status === 'COMING' ? 'success' : guest.rsvp_status === 'NOT_COMING' ? 'error' : 'warning'}
                                            variant="outlined"
                                        />
                                    </TableCell>
                                    <TableCell align="center">{guest.number_of_guests}</TableCell>
                                    <TableCell align="center">
                                        <GiftAmountCell guest={guest} onUpdateGiftAmount={onUpdateGiftAmount} />
                                    </TableCell>
                                    <TableCell align="center">
                                        <GiftKindCell guest={guest} onUpdateGiftKind={onUpdateGiftKind} />
                                    </TableCell>
                                    <TableCell>
                                        <GiftNotesCell guest={guest} onUpdateGiftNotes={onUpdateGiftNotes} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
            <TablePagination
                component="div"
                count={filteredSortedGuests.length}
                page={page}
                onPageChange={(_, newPage) => setPage(newPage)}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={(e) => {
                    setRowsPerPage(parseInt(e.target.value, 10));
                    setPage(0);
                }}
                rowsPerPageOptions={PAGINATION_ROWS}
                labelRowsPerPage="שורות בעמוד:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} מתוך ${count}`}
                sx={{
                    '.MuiTablePagination-toolbar': { px: 1 },
                    color: '#6E5424',
                    overflowX: 'hidden',
                }}
            />

            <Dialog
                open={exportOpen}
                onClose={() => { if (!exporting) setExportOpen(false); }}
                fullWidth
                maxWidth="xs"
                dir="rtl"
                aria-labelledby="gift-export-dialog-title"
            >
                <DialogTitle id="gift-export-dialog-title">ייצוא מתנות לאקסל</DialogTitle>
                <DialogContent>
                    <Typography id="gift-export-side-label" variant="body2" sx={{ mb: 1 }}>סינון לפי צד</Typography>
                    <RadioGroup
                        aria-labelledby="gift-export-side-label"
                        value={exportSide}
                        onChange={(event) => setExportSide(event.target.value as GiftExportSide)}
                    >
                        <FormControlLabel value="all" control={<Radio />} label="ללא סינון" />
                        <FormControlLabel value="חתן" control={<Radio />} label="חתן (כולל משותפים)" />
                        <FormControlLabel value="כלה" control={<Radio />} label="כלה (כולל משותפים)" />
                    </RadioGroup>
                    {search.trim() && <Typography variant="body2" color="text.secondary">הייצוא כולל את תוצאות החיפוש בכל העמודים.</Typography>}
                    {exportError && <Alert severity="error" sx={{ mt: 1 }}>ייצוא הקובץ נכשל. נסו שוב.</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setExportOpen(false)} disabled={exporting}>ביטול</Button>
                    <Button onClick={() => void handleExport()} disabled={exporting || savingGiftNotes} variant="contained" startIcon={<FileDownloadOutlinedIcon />}>
                        {exporting ? 'מייצא...' : 'ייצוא לאקסל'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={selectedGiftKind !== null}
                onClose={() => setSelectedGiftKind(null)}
                fullWidth
                maxWidth="sm"
                dir="rtl"
                aria-labelledby="gift-kind-dialog-title"
                PaperProps={{ sx: { borderRadius: 2, bgcolor: '#FCFAF7', m: { xs: 1.5, sm: 4 } } }}
            >
                <DialogTitle
                    id="gift-kind-dialog-title"
                    sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, fontFamily: "'Frank Ruhl Libre', serif", color: '#73552B', fontWeight: 700 }}
                >
                    <span>מתנות: {selectedGiftKind}</span>
                    <IconButton aria-label="סגירה" onClick={() => setSelectedGiftKind(null)} size="small">
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ px: { xs: 1.5, sm: 2.5 }, pb: 2.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                        <Typography variant="body2" color="text.secondary">
                            {selectedKindGuests.length} אורחים
                        </Typography>
                        <Typography variant="subtitle1" sx={{ color: '#6E5424', fontWeight: 800 }}>
                            סה״כ {fmt(selectedKindTotal)}
                        </Typography>
                    </Box>
                    <TableContainer sx={{ maxHeight: 420, border: '1px solid rgba(201,168,76,0.2)', borderRadius: 1 }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 700, bgcolor: '#FFFCF5' }}>שם</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: '#FFFCF5', whiteSpace: 'nowrap' }}>כמות אורחים</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: '#FFFCF5', whiteSpace: 'nowrap' }}>מתנה</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {selectedKindGuests.map((guest) => (
                                    <TableRow key={guest.id} hover>
                                        <TableCell sx={{ fontWeight: 600 }}>{guest.first_name} {guest.last_name}</TableCell>
                                        <TableCell align="center">{guest.number_of_guests}</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 700 }}>{fmt(Number(guest.gift_amount ?? 0))}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </DialogContent>
            </Dialog>
        </Box>
    );
}
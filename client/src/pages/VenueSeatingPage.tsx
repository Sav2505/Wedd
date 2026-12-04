import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Divider, IconButton, InputAdornment, Paper, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CheckIcon from '@mui/icons-material/Check';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined';
import axios from 'axios';
import FloorPlanCanvas from '../components/FloorPlanCanvas';
import { getEffectivePartySize } from '../utils/effectiveAttendance';
import { getVenueSnapshot, updateVenueCheckin, type VenueGuest, type VenueSnapshot } from '../services/venue.service';

const rsvpLabels = { COMING: 'אישרו הגעה', PENDING: 'ממתינים לתשובה', NOT_COMING: 'סימנו שלא יגיעו' };

function GuestRow({ guest, onSave, onSelectTable, saving }: { guest: VenueGuest; onSave: (guest: VenueGuest, count: number) => void; onSelectTable: (tableNumber: number) => void; saving: boolean }) {
  const [draftCount, setDraftCount] = useState(guest.arrived_count);
  const [edited, setEdited] = useState(false);
  const editVersion = useRef(guest.version);
  const count = edited ? draftCount : guest.arrived_count;
  const expected = getEffectivePartySize(guest);
  const changeCount = (next: number) => {
    if (!edited) editVersion.current = guest.version;
    setDraftCount(next); setEdited(true);
  };
  const save = (next: number, version = guest.version) => { setEdited(false); onSave({ ...guest, version }, next); };

  return <Box sx={{ py: 1.5, borderBottom: '1px solid #e6e9e6' }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, color: '#202e29', overflowWrap: 'anywhere' }}>{guest.full_name}</Typography>
        <Typography variant="body2" sx={{ color: '#64736c' }}>
          {guest.table_number == null ? 'ללא שולחן' : `שולחן ${guest.table_number}`}
          {guest.group_name ? ` · ${guest.group_name}` : ''} · {rsvpLabels[guest.rsvp_status] ?? 'ממתינים לתשובה'} · צפויים {expected}
        </Typography>
        {guest.table_number != null && <Button size="small" sx={{ p: 0, minWidth: 0 }} onClick={() => onSelectTable(guest.table_number!)}>הצגת השולחן במפה</Button>}
        {(guest.vegetarian_count > 0 || guest.vegan_count > 0 || guest.dish_notes) && <Typography variant="body2" sx={{ color: '#815c36', mt: 0.4, overflowWrap: 'anywhere' }}>
          {guest.vegetarian_count > 0 ? `צמחוני ${guest.vegetarian_count} ` : ''}
          {guest.vegan_count > 0 ? `טבעוני ${guest.vegan_count} ` : ''}
          {guest.dish_notes ? `· ${guest.dish_notes}` : ''}
        </Typography>}
      </Box>
      <Chip size="small" label={`הגיעו ${guest.arrived_count}`} sx={{ bgcolor: guest.arrived_count ? '#ddf0e5' : '#f0f2ef', color: guest.arrived_count ? '#226241' : '#53615a', fontWeight: 700 }} />
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', mt: 1 }}>
      <Tooltip title="הפחתת מספר המגיעים"><span><IconButton size="small" aria-label={`הפחתת מספר המגיעים עבור ${guest.full_name}`} disabled={saving || count <= 0} onClick={() => changeCount(count - 1)}><RemoveIcon /></IconButton></span></Tooltip>
      <TextField size="small" type="number" value={count} disabled={saving} onChange={event => {
        const next = Number(event.target.value);
        if (Number.isInteger(next) && next >= 0 && next <= 100) changeCount(next);
      }} inputProps={{ min: 0, max: 100, 'aria-label': `מספר שהגיעו עבור ${guest.full_name}`, style: { textAlign: 'center' } }} sx={{ width: 70 }} />
      <Tooltip title="הגדלת מספר המגיעים"><span><IconButton size="small" aria-label={`הגדלת מספר המגיעים עבור ${guest.full_name}`} disabled={saving || count >= 100} onClick={() => changeCount(count + 1)}><AddIcon /></IconButton></span></Tooltip>
      <Button size="small" variant="contained" disableElevation disabled={saving || (!edited && count === guest.arrived_count)} onClick={() => save(count, editVersion.current)} startIcon={<CheckIcon />} sx={{ bgcolor: '#236649' }}>שמירה</Button>
      {expected > 0 && <Button size="small" disabled={saving || guest.arrived_count === expected} onClick={() => save(expected)}>כולם הגיעו</Button>}
      {count > expected && <Typography variant="caption" color="warning.main">יותר מהכמות הצפויה</Typography>}
    </Box>
  </Box>;
}

export default function VenueSeatingPage() {
  const token = window.location.hash.slice(1);
  const [snapshot, setSnapshot] = useState<VenueSnapshot | null>(null);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestId.current;
    if (!token) return;
    try {
      const next = await getVenueSnapshot(token);
      if (request !== requestId.current) return;
      setSnapshot(next); setUpdatedAt(new Date()); setError('');
    } catch (failure) {
      if (request !== requestId.current) return;
      if (axios.isAxiosError(failure) && failure.response?.status === 401) {
        setSnapshot(null); setError('הקישור לא תקין או בוטל. בקשו קישור חדש מבעלי האירוע.');
      } else setError('לא ניתן לעדכן את הנתונים. בדקו את החיבור ונסו שוב.');
    }
  }, [token]);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 15000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); window.removeEventListener('focus', onFocus); requestId.current += 1; };
  }, [refresh]);

  async function save(guest: VenueGuest, count: number) {
    setSavingId(guest.id); setNotice('');
    try {
      await updateVenueCheckin(token, guest, count);
      await refresh();
      setNotice(`ההגעה של ${guest.full_name} עודכנה`);
    } catch (failure) {
      await refresh();
      setNotice(axios.isAxiosError(failure) && failure.response?.status === 409
        ? 'הנתון עודכן בעמדה אחרת. הנתונים רועננו, בדקו ונסו שוב.' : 'ההגעה לא נשמרה. בדקו את החיבור ונסו שוב.');
    } finally { setSavingId(null); }
  }

  const guests = snapshot?.guests ?? [];
  const visibleError = token ? error : 'הקישור לאולם אינו תקין. בקשו קישור חדש מבעלי האירוע.';
  const tables = snapshot?.tables ?? [];
  const selectedTable = tables.find(table => table.id === selectedTableId);
  const mapTables = tables.map(table => ({ ...table, guests: guests.filter(guest => guest.table_number === table.table_number) }));
  const query = search.trim().toLocaleLowerCase('he');
  const filtered = guests.filter(guest => (!query || guest.full_name.toLocaleLowerCase('he').includes(query))
    && (!selectedTable || guest.table_number === selectedTable.table_number));
  const arrived = guests.reduce((sum, guest) => sum + guest.arrived_count, 0);
  const expected = guests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0);
  const tableGuests = selectedTable ? guests.filter(guest => guest.table_number === selectedTable.table_number) : [];
  const tableExpected = tableGuests.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0);
  const tableVegetarian = tableGuests.filter(guest => guest.rsvp_status !== 'NOT_COMING').reduce((sum, guest) => sum + guest.vegetarian_count, 0);
  const tableVegan = tableGuests.filter(guest => guest.rsvp_status !== 'NOT_COMING').reduce((sum, guest) => sum + guest.vegan_count, 0);
  const tableRegular = tableGuests.filter(guest => guest.rsvp_status !== 'NOT_COMING').reduce((sum, guest) => sum + Math.max(0, guest.number_of_guests - guest.vegetarian_count - guest.vegan_count), 0);

  return <Box dir="rtl" sx={{ minHeight: '100vh', bgcolor: '#f4f6f3', color: '#202e29', pb: 5 }}>
    <Box sx={{ bgcolor: '#173e32', color: 'white', py: 2, px: { xs: 2, md: 4 } }}>
      <Box sx={{ maxWidth: 1400, mx: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="overline" sx={{ color: '#b4d6c3', fontWeight: 700 }}>קבלת פנים · אולם</Typography>
          <Typography variant="h5" sx={{ fontWeight: 700, fontFamily: "'Frank Ruhl Libre', serif" }}>{snapshot ? `${snapshot.info.bride_name} ו${snapshot.info.groom_name}` : 'מפת הושבה'}</Typography>
          {snapshot?.info.venue_name && <Typography variant="body2" sx={{ color: '#c4dfd0' }}>{snapshot.info.venue_name}</Typography>}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {snapshot && <Box><Typography variant="h5" fontWeight={700}>{arrived} <Typography component="span" variant="body2">/ {expected}</Typography></Typography><Typography variant="caption" sx={{ color: '#c4dfd0' }}>אנשים הגיעו / צפויים</Typography></Box>}
          <Tooltip title="רענון"><IconButton aria-label="רענון" onClick={() => void refresh()} sx={{ color: 'white' }}><RefreshIcon /></IconButton></Tooltip>
        </Box>
      </Box>
    </Box>
    <Box sx={{ maxWidth: 1400, mx: 'auto', px: { xs: 2, md: 4 }, pt: 2 }}>
      {visibleError && <Alert severity="error" sx={{ mb: 2 }}>{visibleError}{snapshot && ' הנתונים המוצגים עשויים להיות ישנים.'}</Alert>}
      {notice && <Alert severity={notice.includes('עודכנה') ? 'success' : 'warning'} onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {!snapshot && !visibleError && <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}><CircularProgress /></Box>}
      {snapshot && <>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">{updatedAt ? `עודכן לאחרונה ${updatedAt.toLocaleTimeString('he-IL')}` : ''} · {tables.length} שולחנות · {guests.length} רשומות מוזמנים</Typography>
          <Typography variant="body2" color="text.secondary">{guests.filter(guest => guest.table_number == null).length} ללא שולחן</Typography>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(360px, 480px)' }, gap: 2, alignItems: 'start' }}>
          <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 1, minWidth: 0 }}>
            <Tabs value={tab} onChange={(_, value: number) => setTab(value)} aria-label="תצוגת שולחנות" sx={{ mb: 2 }}><Tab label="מפת הושבה" /><Tab label="רשימת שולחנות" /></Tabs>
            {tab === 0 ? <FloorPlanCanvas tables={mapTables} elements={snapshot.info.floor_plan_elements ?? []} editable={false} selectedId={selectedTableId} highlightedTableId={selectedTableId} stageLabel={snapshot.info.stage_label ?? 'חופה'} entrancePosition={snapshot.info.entrance_position} tableScaleFactor={Number(snapshot.info.table_scale_factor) || 1} onSelectTable={id => { setSelectedTableId(id); setSearch(''); }} />
              : <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 1 }}>{tables.map(table => {
                const tablePeople = guests.filter(guest => guest.table_number === table.table_number);
                return <Button key={table.id} variant={selectedTableId === table.id ? 'contained' : 'outlined'} onClick={() => { setSelectedTableId(table.id); setSearch(''); }} sx={{ minHeight: 80, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', borderColor: '#cbd7d0', color: selectedTableId === table.id ? 'white' : '#244d3b', bgcolor: selectedTableId === table.id ? '#236649' : 'transparent' }}>
                  <strong>שולחן {table.table_number}</strong><span>{table.label || `${tablePeople.reduce((sum, guest) => sum + getEffectivePartySize(guest), 0)} / ${table.capacity} מקומות`}</span>
                </Button>;
              })}</Box>}
          </Paper>
          <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 1, minWidth: 0 }}>
            <TextField fullWidth size="small" label="חיפוש מוזמן" placeholder="הקלידו שם" value={search} onChange={event => { setSearch(event.target.value); setSelectedTableId(null); }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }} />
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 2 }}>
              <Box><Typography variant="h6" fontWeight={700}>{selectedTable ? `שולחן ${selectedTable.table_number}` : query ? 'תוצאות חיפוש' : 'כל המוזמנים'}</Typography>
                {selectedTable?.label && <Typography variant="body2" color="text.secondary">{selectedTable.label}</Typography>}
              </Box>
              {selectedTable && <Button size="small" onClick={() => setSelectedTableId(null)}>כל המוזמנים</Button>}
            </Box>
            {selectedTable && <Box sx={{ bgcolor: '#f2f6f2', p: 1.5, mt: 1, borderRadius: 1 }}>
              <Typography variant="body2"><PlaceOutlinedIcon sx={{ fontSize: 16, verticalAlign: 'middle', ml: 0.5 }} />צפויים {tableExpected} / {selectedTable.capacity} מקומות · הגיעו {tableGuests.reduce((sum, guest) => sum + guest.arrived_count, 0)}</Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}><RestaurantOutlinedIcon sx={{ fontSize: 16, verticalAlign: 'middle', ml: 0.5 }} />מנות לפי נתוני המוזמנים: רגיל {tableRegular} · צמחוני {tableVegetarian} · טבעוני {tableVegan}</Typography>
            </Box>}
            <Divider sx={{ mt: 1.5 }} />
            <Box sx={{ maxHeight: { lg: '70vh' }, overflowY: 'auto' }}>
              {filtered.map(guest => <GuestRow key={guest.id} guest={guest} onSave={(target, count) => void save(target, count)} onSelectTable={tableNumber => {
                const table = tables.find(item => item.table_number === tableNumber);
                if (table) { setSelectedTableId(table.id); setSearch(''); setTab(0); }
              }} saving={savingId === guest.id} />)}
              {!filtered.length && <Typography color="text.secondary" sx={{ py: 3 }}>לא נמצאו מוזמנים</Typography>}
            </Box>
          </Paper>
        </Box>
      </>}
    </Box>
  </Box>;
}
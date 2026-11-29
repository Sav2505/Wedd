import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton,
  InputAdornment, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import { getMessageDeliveryHistory, type MessageDeliveryHistory } from '../services/messageDeliveryHistory.service';
import { directMessageOptions } from '../utils/directWeddingMessages';
import { formatMessageDeliveryDate, normalizeGuestSearch } from '../utils/messageDeliveryHistory';

interface Props {
  weddingId: number;
  onClose: () => void;
}

export default function MessageDeliveryHistoryModal({ weddingId, onClose }: Props) {
  const [history, setHistory] = useState<MessageDeliveryHistory | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getMessageDeliveryHistory(weddingId)
      .then((data) => { if (active) setHistory(data); })
      .catch(() => { if (active) setError('לא ניתן לטעון את מעקב ההודעות.'); });
    return () => { active = false; };
  }, [weddingId, attempt]);

  const searchTerm = normalizeGuestSearch(search);
  const guests = history?.guests.filter((guest) => normalizeGuestSearch(guest.full_name).includes(searchTerm)) ?? [];
  const columns = [
    ...directMessageOptions.map((option) => ({ key: option.value, label: option.label, detail: '' })),
    ...(history?.customMessages ?? []).map((message, index) => ({
      key: `custom:${message.id}`,
      label: `הודעה אישית ${index + 1}`,
      detail: `${formatMessageDeliveryDate(message.scheduled_at)} · ${message.message_body}`,
    })),
  ];
  const deliveries = new Map(history?.deliveries.map((delivery) => [`${delivery.guest_id}:${delivery.message_key}`, delivery]));

  return (
    <Dialog open onClose={onClose} maxWidth="lg" fullWidth dir="rtl" aria-labelledby="message-history-title"
      PaperProps={{ sx: { borderRadius: 2, maxHeight: { xs: '92dvh', sm: '85vh' }, m: { xs: 1, sm: 3 } } }}>
      <DialogTitle id="message-history-title" sx={{ px: { xs: 2, sm: 3 }, pt: 2.5, pb: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <Box>
          <Typography component="h2" sx={{ fontFamily: "'Frank Ruhl Libre', serif", fontSize: '1.6rem', lineHeight: 1.2, fontWeight: 700, color: '#33312d' }}>מעקב הודעות לאורחים</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.6 }}>
            {history ? `${history.guests.length} אורחים · ${columns.length} סוגי הודעות` : 'הודעות WhatsApp'}
          </Typography>
        </Box>
        <Tooltip title="סגירה"><IconButton onClick={onClose} aria-label="סגירה" size="small"><CloseIcon /></IconButton></Tooltip>
      </DialogTitle>
      <DialogContent sx={{ px: { xs: 2, sm: 3 }, pb: 3, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {error ? (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>ניסיון חוזר</Button>} sx={{ mt: 2 }}>{error}</Alert>
        ) : !history ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1.5, py: 8 }}><CircularProgress size={22} /><Typography>טוען נתוני שליחה...</Typography></Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, py: 2 }}>
              <TextField size="small" label="חיפוש לפי שם מלא" value={search} onChange={(event) => setSearch(event.target.value)}
                sx={{ width: { xs: '100%', sm: 300 } }}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{searchTerm ? `${guests.length} תוצאות · ` : ''}* מועד משוער</Typography>
            </Box>
            {history.guests.length === 0 ? (
              <Typography sx={{ textAlign: 'center', py: 7, color: 'text.secondary' }}>עדיין אין אורחים ברשימה</Typography>
            ) : guests.length === 0 ? (
              <Typography sx={{ textAlign: 'center', py: 7, color: 'text.secondary' }}>לא נמצאו אורחים התואמים לחיפוש</Typography>
            ) : (
              <TableContainer sx={{ border: '1px solid #e8e4de', borderRadius: 1, overflow: 'auto', flex: 1 }}>
                <Table stickyHeader size="small" aria-label="מעקב שליחת הודעות לאורחים" sx={{ minWidth: 850, borderCollapse: 'separate', '& .MuiTableCell-root': { borderColor: '#eeeae5', py: 1.5 } }}>
                  <TableHead><TableRow>
                    <TableCell sx={{ position: 'sticky', right: 0, zIndex: 4, minWidth: 160, bgcolor: '#f6f5f2 !important', fontWeight: 700 }}>שם האורח</TableCell>
                    {columns.map((column) => <TableCell key={column.key} align="center" sx={{ minWidth: 145, bgcolor: '#f6f5f2 !important', fontWeight: 700, color: '#494641' }}>
                      {column.detail ? <Tooltip title={column.detail} placement="top"><Box component="span" tabIndex={0} sx={{ cursor: 'help', borderBottom: '1px dotted #a98e54' }}>{column.label}</Box></Tooltip> : column.label}
                    </TableCell>)}
                  </TableRow></TableHead>
                  <TableBody>{guests.map((guest) => <TableRow key={guest.id} hover>
                    <TableCell component="th" scope="row" sx={{ position: 'sticky', right: 0, zIndex: 1, bgcolor: '#fff', fontWeight: 600, boxShadow: '-3px 0 6px rgba(0,0,0,0.04)' }}>{guest.full_name}</TableCell>
                    {columns.map((column) => {
                      const delivery = deliveries.get(`${guest.id}:${column.key}`);
                      return <TableCell key={column.key} align="center" sx={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: '#426c55' }}>
                        {delivery && <Box component="span" dir="ltr">{formatMessageDeliveryDate(delivery.sent_at)}{delivery.estimated && <Box component="span" aria-label="מועד משוער" sx={{ color: '#9b7b3b', fontWeight: 700 }}> *</Box>}</Box>}
                      </TableCell>;
                    })}
                  </TableRow>)}</TableBody>
                </Table>
              </TableContainer>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
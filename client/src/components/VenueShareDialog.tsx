import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { createVenueLink, revokeVenueLink } from '../services/venue.service';

export default function VenueShareDialog() {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function create(replace = false) {
    setBusy(true); setError(''); setMessage('');
    try { setLink(await createVenueLink(replace)); }
    catch { setError('לא ניתן ליצור קישור לאולם. בדקו את הגדרות השרת ונסו שוב.'); }
    finally { setBusy(false); }
  }

  async function revoke() {
    if (!window.confirm('לבטל את הקישור? כל עמדות האולם ינותקו.')) return;
    setBusy(true); setError('');
    try { await revokeVenueLink(); setLink(''); setMessage('הקישור בוטל'); }
    catch { setError('לא ניתן לבטל את הקישור'); }
    finally { setBusy(false); }
  }

  return <>
    <Button size="small" variant="outlined" startIcon={<LinkIcon />} onClick={() => { setOpen(true); void create(); }}>קישור לאולם</Button>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>קישור לקבלת פנים באולם</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>כל מי שמחזיק בקישור יכול לראות את רשימת המוזמנים ולסמן הגעה. שתפו אותו רק עם אנשי האולם.</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
        {link && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <TextField value={link} fullWidth size="small" inputProps={{ 'aria-label': 'קישור לאולם', dir: 'ltr', readOnly: true }} />
          <Button aria-label="העתקת הקישור" title="העתקת הקישור" disabled={busy} onClick={async () => {
            try { await navigator.clipboard.writeText(link); setMessage('הקישור הועתק'); }
            catch { setError('לא ניתן להעתיק אוטומטית, אפשר לבחור את הקישור ולהעתיק ידנית'); }
          }}><ContentCopyIcon /></Button>
        </Box>}
      </DialogContent>
      <DialogActions>
        {link && <Button color="error" disabled={busy} onClick={() => void revoke()}>ביטול הקישור</Button>}
        {link && <Button disabled={busy} onClick={() => { if (window.confirm('להחליף את הקישור? הקישור הקודם יפסיק לעבוד.')) void create(true); }}>החלפת קישור</Button>}
        {!link && <Button disabled={busy} onClick={() => void create()}>יצירת קישור</Button>}
        <Button onClick={() => setOpen(false)}>סגירה</Button>
      </DialogActions>
    </Dialog>
  </>;
}
import { useMemo, useState } from 'react';
import { Box, Card, CardContent, IconButton, InputAdornment, LinearProgress, TextField, Tooltip, Typography, Divider } from '@mui/material';
import { ManagedGuest } from '../../../types/domain';
import { motion } from 'framer-motion';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import AssignmentIcon from '@mui/icons-material/Assignment';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import PaymentsIcon from '@mui/icons-material/Payments';
import SavingsIcon from '@mui/icons-material/Savings';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import CalculateIcon from '@mui/icons-material/Calculate';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { WeddingTask } from '../../../types/domain';
import { getTaskBudgetTotal } from '../../../utils/taskBudget';

// Global Variables
const expectedComingPresent = 0.8;

// ─── Helpers ─────────────────────────────────────────────────

function fmt(n: number) {
  return `₪${n.toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

// ─── Animated Counter ────────────────────────────────────────

function AnimCounter({ value, prefix = '', suffix = '' }: { value: number; prefix?: string; suffix?: string }) {
  return (
    <motion.span
      key={value}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {prefix}{value.toLocaleString('he-IL', { maximumFractionDigits: 0 })}{suffix}
    </motion.span>
  );
}

// ─── Single Summary Card ─────────────────────────────────────

interface CardData {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  accent?: string;
  delay: number;
}

function SummaryCard({ label, value, sub, icon, accent = '#C9A84C', delay }: CardData) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay, ease: 'easeOut' }}
      style={{ height: '100%' }}
    >
      <Card
        sx={{
          height: '100%',
          borderRadius: 3,
          boxShadow: '0 2px 16px rgba(0,0,0,0.07)',
          position: 'relative',
          overflow: 'hidden',
          transition: 'box-shadow 0.25s, transform 0.25s',
          '&:hover': { boxShadow: '0 6px 24px rgba(0,0,0,0.12)', transform: 'translateY(-2px)' },
        }}
      >
        {/* Accent left border */}
        <Box sx={{ position: 'absolute', top: 0, right: 0, width: 4, height: '100%', background: accent, borderRadius: '0 4px 4px 0' }} />
        <CardContent sx={{ p: 2.5, pr: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.78rem', lineHeight: 1.3 }}>
              {label}
            </Typography>
            <Box sx={{ color: accent, opacity: 0.8, ml: 1 }}>{icon}</Box>
          </Box>
          <Typography variant="h5" sx={{ fontWeight: 800, color: 'text.primary', lineHeight: 1.1, mb: sub ? 1 : 0 }}>
            {value}
          </Typography>
          {sub}
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ─── Main Component ──────────────────────────────────────────

interface Props {
  tasks: WeddingTask[];
  guests: ManagedGuest[];
  guestCount: number;
  confirmedCount: number;
  avgGift: number;
  invitationRoundStarted: boolean;
  onAvgGiftChange: (v: number) => void;
}

export default function TaskSummaryCards({ tasks, guests, guestCount, confirmedCount, avgGift, invitationRoundStarted, onAvgGiftChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [draftGift, setDraftGift] = useState<string>('');

  function startEdit() {
    setDraftGift(String(avgGift));
    setEditing(true);
  }

  function confirmEdit() {
    const v = parseFloat(draftGift);
    if (!isNaN(v) && v >= 0) onAvgGiftChange(v);
    setEditing(false);
  }

  function cancelEdit() {
    setEditing(false);
  }

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const pending = tasks.filter(t => !['completed', 'cancelled'].includes(t.status)).length;
    const budget = tasks.reduce((s, t) => s + getTaskBudgetTotal(t), 0);
    const paid = tasks.reduce((s, t) => s + Number(t.paid_amount), 0);
    const remaining = budget - paid;
    const deposits = tasks.reduce((s, t) => s + Number(t.deposit), 0);
    const income = invitationRoundStarted
      ? Math.round(confirmedCount * 0.9) * avgGift
      : guestCount * avgGift * expectedComingPresent;
    const profitLoss = income - budget;
    const paidPct = budget > 0 ? Math.min(100, (paid / budget) * 100) : 0;
    const completePct = total > 0 ? Math.round((completed / total) * 100) : 0;

    // ─── Actual (real) figures based on recorded gift amounts
    const actualIncome = guests.reduce((s, g) => s + Number(g.gift_amount ?? 0), 0);
    const actualProfitLoss = actualIncome - budget;

    return { total, completed, pending, budget, paid, remaining, deposits, income, profitLoss, paidPct, completePct, actualIncome, actualProfitLoss };
  }, [tasks, guests, guestCount, confirmedCount, avgGift, invitationRoundStarted]);

  const isProfitable = stats.profitLoss >= 0;
  const isActuallyProfitable = stats.actualProfitLoss >= 0;
  const isZeroProfit = stats.actualProfitLoss === 0;

  const cards: CardData[] = [
    {
      label: 'סה"כ משימות',
      value: <AnimCounter value={stats.total} suffix=" משימות" />,
      icon: <AssignmentIcon />,
      delay: 0,
    },
    {
      label: 'הושלמו',
      value: <AnimCounter value={stats.completed} suffix=" הושלמו" />,
      sub: (
        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">{stats.completePct}% הושלם</Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={stats.completePct}
            sx={{
              height: 6, borderRadius: 3,
              bgcolor: 'rgba(0,0,0,0.08)',
              '& .MuiLinearProgress-bar': { background: 'linear-gradient(90deg, #81c784, #4caf50)', borderRadius: 3 },
            }}
          />
        </Box>
      ),
      icon: <CheckCircleOutlineIcon />,
      accent: '#4caf50',
      delay: 0.06,
    },
    {
      label: 'ממתין לביצוע',
      value: <AnimCounter value={stats.pending} suffix=" נותרו" />,
      icon: <PendingActionsIcon />,
      accent: '#ff9800',
      delay: 0.12,
    },
    {
      label: 'עלות כוללת',
      value: <AnimCounter value={stats.budget} prefix="₪" />,
      icon: <AccountBalanceWalletIcon />,
      delay: 0.18,
    },
    {
      label: 'שולם עד כה',
      value: <AnimCounter value={stats.paid} prefix="₪" />,
      sub: (
        <Box>
          <LinearProgress
            variant="determinate"
            value={stats.paidPct}
            sx={{
              height: 6, borderRadius: 3, mt: 1,
              bgcolor: 'rgba(0,0,0,0.08)',
              '& .MuiLinearProgress-bar': { background: 'linear-gradient(90deg, #E0C97A, #C9A84C)', borderRadius: 3 },
            }}
          />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            {Math.round(stats.paidPct)}% מהתקציב שולם
          </Typography>
        </Box>
      ),
      icon: <PaymentsIcon />,
      accent: '#C9A84C',
      delay: 0.24,
    },
    {
      label: 'נותר לתשלום',
      value: <AnimCounter value={stats.remaining} prefix="₪" />,
      icon: <SavingsIcon />,
      accent: stats.remaining > 0 ? '#ef5350' : '#4caf50',
      delay: 0.30,
    },
    {
      label: 'מקדמות ששולמו',
      value: <AnimCounter value={stats.deposits} prefix="₪" />,
      icon: <AccountBalanceWalletIcon />,
      accent: '#7b57c9',
      delay: 0.36,
    },
    {
      label: 'הכנסה צפויה',
      value: <>{fmt(stats.income)}</>,
      sub: (
        <Box sx={{ mt: 0.5 }}>
          {editing ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
              <TextField
                size="small"
                type="number"
                value={draftGift}
                onChange={e => setDraftGift(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') cancelEdit(); }}
                autoFocus
                inputProps={{ min: 0, step: 10, style: { padding: '3px 6px', fontSize: '0.78rem', width: 64 } }}
                InputProps={{ startAdornment: <InputAdornment position="start"><Typography variant="caption">₪</Typography></InputAdornment> }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 1.5 } }}
              />
              <IconButton size="small" onClick={confirmEdit} sx={{ color: 'success.main', p: 0.4 }}><CheckIcon sx={{ fontSize: 16 }} /></IconButton>
              <IconButton size="small" onClick={cancelEdit} sx={{ color: 'text.disabled', p: 0.4 }}><CloseIcon sx={{ fontSize: 16 }} /></IconButton>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="caption" color="text.secondary">
                {invitationRoundStarted
                  ? `${Math.round(confirmedCount * 0.9)} מתוך ${confirmedCount} מאשרים × ₪${avgGift.toLocaleString('he-IL')}`
                  : `${guestCount} אורחים × ₪${avgGift.toLocaleString('he-IL')} × ${expectedComingPresent * 100}%`}
              </Typography>
              <Tooltip title="ערוך סכום מתנה ממוצע">
                <IconButton size="small" onClick={startEdit} sx={{ p: 0.3, color: 'text.disabled', '&:hover': { color: 'primary.main' } }}>
                  <EditOutlinedIcon sx={{ fontSize: 13 }} />
                </IconButton>
              </Tooltip>
            </Box>
          )}
        </Box>
      ),
      icon: <TrendingUpIcon />,
      accent: '#26a69a',
      delay: 0.42,
    },
    {
      label: 'רווח / הפסד צפוי',
      value: (
        <Typography
          component="span"
          variant="h5"
          sx={{ fontWeight: 800, color: isProfitable ? isZeroProfit ? 'orange' : '#2e7d32' : '#c62828', lineHeight: 1.1 }}
        >
          {isProfitable ? isZeroProfit ? '' : '+' : ''}{fmt(stats.profitLoss)}
        </Typography>
      ),
      icon: <CalculateIcon />,
      accent: isProfitable ? isZeroProfit ? 'orange' : '#4caf50' : '#ef5350',
      delay: 0.48,
    },
  ];

  const actualCards: CardData[] = [
    {
      label: 'מתנות שהתקבלו בפועל',
      value: <>{fmt(stats.actualIncome)}</>,
      sub: (
        <Typography variant="caption" color="text.secondary">
          לפי סכומים שתועדו מהאורחים
        </Typography>
      ),
      icon: <PaymentsIcon />,
      accent: '#26a69a',
      delay: 0.54,
    },
    {
      label: 'רווח / הפסד בפועל',
      value: (
        <Typography
          component="span"
          variant="h5"
          sx={{ fontWeight: 800, color: isActuallyProfitable ? isZeroProfit ? 'orange' : '#2e7d32' : '#c62828', lineHeight: 1.1 }}
        >
          {isActuallyProfitable ? isZeroProfit ? '' : '+' : ''}{fmt(stats.actualProfitLoss)}
        </Typography>
      ),
      icon: <CalculateIcon />,
      accent: isActuallyProfitable ? isZeroProfit ? 'orange' : '#4caf50' : '#ef5350',
      delay: 0.6,
    },
  ];

  return (
    <Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        {cards.map((card, i) => (
          <SummaryCard key={i} {...card} />
        ))}
      </Box>

      <Divider sx={{ my: 3, borderColor: 'rgba(201,168,76,0.25)' }}>
        <Typography
          variant="overline"
          sx={{ color: '#9A7833', fontWeight: 700, letterSpacing: 1, px: 1 }}
        >
          רווח / הפסד בפועל
        </Typography>
      </Divider>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        {actualCards.map((card, i) => (
          <SummaryCard key={i} {...card} />
        ))}
      </Box>
    </Box>
  );
}

export const URGENCY_META = {
  CRITICAL: {
    label: 'CRITICAL',
    rank: 3,
    color: '#dc2626',
    bg: '#fef2f2',
    border: '#fecaca',
  },
  HIGH: {
    label: 'HIGH',
    rank: 2,
    color: '#ea580c',
    bg: '#fff7ed',
    border: '#fed7aa',
  },
  STANDARD: {
    label: 'STANDARD',
    rank: 1,
    color: '#0284c7',
    bg: '#f0f9ff',
    border: '#bae6fd',
  },
};

export function resolveRequestUrgency(req) {
  const explicit = String(req?.urgency || '').toUpperCase().trim();
  if (URGENCY_META[explicit]) {
    return URGENCY_META[explicit];
  }
  const needed = Number(req?.quantityNeeded) || 0;
  const received = Number(req?.quantityReceived) || 0;
  const committed = Number(req?.quantityCommitted) || 0;
  const remaining = Math.max(0, needed - received - committed);
  const pctRemaining = needed > 0 ? Math.round((remaining / needed) * 100) : 0;

  if (pctRemaining >= 80) return URGENCY_META.CRITICAL;
  if (pctRemaining >= 40) return URGENCY_META.HIGH;
  return URGENCY_META.STANDARD;
}

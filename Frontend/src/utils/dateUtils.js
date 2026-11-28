/**
 * Shared date/time parsing, formatting, and descending-sort helpers
 * for donations and NGO resource requests.
 */

const DEFAULT_DATE_KEYS = ['donatedAt', 'createdAt', 'updatedAt', 'date'];

export const getObjectIdTimestampMs = (id) => {
  if (typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id)) {
    return parseInt(id.slice(0, 8), 16) * 1000;
  }
  return null;
};

export const extractTimestampMs = (value) => {
  if (value === null || value === undefined || value === '') return null;

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value < 10000000000 ? value * 1000 : value;
  }

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      return Number.isFinite(num) && num > 0
        ? (num < 10000000000 ? num * 1000 : num)
        : null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      const localDate = new Date(y, m - 1, d);
      return Number.isNaN(localDate.getTime()) ? null : localDate.getTime();
    }

    const parsed = new Date(trimmed);
    const ms = parsed.getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  return null;
};

export const getRecordTimestampMs = (record, keys = DEFAULT_DATE_KEYS) => {
  if (!record || typeof record !== 'object') return 0;

  for (const key of keys) {
    const ms = extractTimestampMs(record[key]);
    if (ms !== null) return ms;
  }

  return getObjectIdTimestampMs(record._id || record.id) ?? 0;
};

export const sortByNewest = (items, keys = DEFAULT_DATE_KEYS) => {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => getRecordTimestampMs(b, keys) - getRecordTimestampMs(a, keys));
};

export const formatDateTime = (value, fallbackId = null) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const ms = extractTimestampMs(value);
    if (ms !== null) {
      return new Date(ms).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }

  const ms = extractTimestampMs(value) ?? getObjectIdTimestampMs(fallbackId);
  if (ms === null) {
    return value ? String(value) : 'N/A';
  }

  return new Date(ms).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatRecordDateTime = (record, keys = DEFAULT_DATE_KEYS) => {
  if (!record || typeof record !== 'object') return 'N/A';

  for (const key of keys) {
    if (record[key] !== null && record[key] !== undefined && record[key] !== '') {
      return formatDateTime(record[key], record._id || record.id);
    }
  }

  return formatDateTime(null, record._id || record.id);
};

export const splitRecordDateTime = (record, keys = DEFAULT_DATE_KEYS) => {
  let raw = null;
  if (record && typeof record === 'object') {
    for (const key of keys) {
      if (record[key] !== null && record[key] !== undefined && record[key] !== '') {
        raw = record[key];
        break;
      }
    }
  }

  const fallbackId = record?._id || record?.id || null;

  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const ms = extractTimestampMs(raw);
    if (ms !== null) {
      const dateStr = new Date(ms).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      return { date: dateStr, time: '', full: dateStr };
    }
  }

  const ms = extractTimestampMs(raw) ?? getObjectIdTimestampMs(fallbackId);
  if (ms === null) {
    const fallback = raw ? String(raw) : 'N/A';
    return { date: fallback, time: '', full: fallback };
  }

  const d = new Date(ms);
  const date = d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { date, time, full: `${date}, ${time}` };
};


export const METRICS = {
  rating: {
    label: 'Average Rating',
    key: 'rating',
    unit: '/ 5',
    domain: [0, 5],
    format: (v) => (v != null ? v.toFixed(1) : '—'),
    yTickFormatter: (v) => `${v} / 5`,
    badgeFormat: (arr) => (arr.reduce((s, d) => s + (d.rating ?? 0), 0) / arr.length).toFixed(1),
  },
  nps: {
    label: 'NPS',
    key: 'nps',
    unit: '',
    domain: [-100, 100],
    format: (v) => (v != null ? Math.round(v).toString() : '—'),
    yTickFormatter: (v) => `${v}`,
    badgeFormat: (arr) => Math.round(arr.reduce((s, d) => s + (d.nps ?? 0), 0) / arr.length).toString(),
  },
  reviewVolume: {
    label: 'Review Volume',
    key: 'reviewVolume',
    unit: '',
    domain: [0, 'auto'],
    format: (v) => (v != null ? v.toLocaleString() : '—'),
    yTickFormatter: (v) => v.toLocaleString(),
    badgeFormat: (arr) => arr.reduce((s, d) => s + (d.reviewVolume ?? 0), 0).toLocaleString(),
  },
  positiveSentiment: {
    label: 'Positive Sentiment',
    key: 'positiveSentiment',
    unit: '%',
    domain: [0, 100],
    format: (v) => (v != null ? `${v.toFixed(1)}%` : '—'),
    yTickFormatter: (v) => `${v}%`,
    badgeFormat: (arr) => `${(arr.reduce((s, d) => s + (d.positiveSentiment ?? 0), 0) / arr.length).toFixed(1)}%`,
  },
};

export function clampValue(value, metric) {
  if (value == null || isNaN(value)) return null;
  const [min, max] = METRICS[metric].domain;
  if (max === 'auto') return Math.max(0, value);
  return Math.min(max, Math.max(min, value));
}

export const FILTER_OPTIONS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'quarterly', label: 'Quarterly' },
];

export const METRIC_OPTIONS = [
  { key: 'rating', label: 'Avg Rating' },
  { key: 'nps', label: 'NPS' },
  { key: 'reviewVolume', label: 'Review Volume' },
  { key: 'positiveSentiment', label: 'Sentiment' },
];

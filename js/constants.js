// Categories are shared by itinerary stops and expenses.
export const CATEGORIES = {
  sight: { label: 'Sightseeing', icon: '🏛️', color: '#10b981' },
  food: { label: 'Food & drink', icon: '🍜', color: '#f59e0b' },
  transport: { label: 'Transport', icon: '🚆', color: '#3b82f6' },
  lodging: { label: 'Lodging', icon: '🏨', color: '#8b5cf6' },
  activity: { label: 'Activity', icon: '🎟️', color: '#ef4444' },
  shopping: { label: 'Shopping', icon: '🛍️', color: '#ec4899' },
  other: { label: 'Other', icon: '📌', color: '#94a3b8' },
};

export const catOf = (key) => CATEGORIES[key] || CATEGORIES.other;

export const PAYMENT_METHODS = { card: 'Card', cash: 'Cash', other: 'Other' };

export const CURRENCIES = [
  'KRW', 'USD', 'EUR', 'JPY', 'GBP', 'CNY', 'TWD', 'HKD', 'SGD', 'THB',
  'VND', 'PHP', 'MYR', 'IDR', 'AUD', 'NZD', 'CAD', 'CHF', 'MXN',
];

// Colours cycle per trip day on the map and in day chips.
export const DAY_COLORS = ['#0f766e', '#c2410c', '#7c3aed', '#2563eb', '#be185d', '#4d7c0f', '#b45309', '#0e7490'];
export const dayColor = (i) => DAY_COLORS[((i % DAY_COLORS.length) + DAY_COLORS.length) % DAY_COLORS.length];

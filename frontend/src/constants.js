import {
  Car,
  Film,
  GraduationCap,
  HeartPulse,
  Package,
  ShoppingBag,
  Utensils,
  Zap,
} from 'lucide-react';

export const CATEGORY_LIST = [
  'Food',
  'Travel',
  'Bills',
  'Shopping',
  'Health',
  'Education',
  'Entertainment',
  'Other',
];

export const CATEGORIES = {
  Food: {
    key: 'Food',
    label: 'Food',
    color: '#F97316',
    softDark: 'rgba(249, 115, 22, 0.16)',
    softLight: 'rgba(249, 115, 22, 0.12)',
    glow: 'rgba(249, 115, 22, 0.24)',
    icon: Utensils,
    tagline: 'Meals, chai, groceries',
  },
  Travel: {
    key: 'Travel',
    label: 'Travel',
    color: '#0EA5E9',
    softDark: 'rgba(14, 165, 233, 0.16)',
    softLight: 'rgba(14, 165, 233, 0.12)',
    glow: 'rgba(14, 165, 233, 0.24)',
    icon: Car,
    tagline: 'Auto, cab, fuel, tickets',
  },
  Bills: {
    key: 'Bills',
    label: 'Bills',
    color: '#6366F1',
    softDark: 'rgba(99, 102, 241, 0.18)',
    softLight: 'rgba(99, 102, 241, 0.11)',
    glow: 'rgba(99, 102, 241, 0.24)',
    icon: Zap,
    tagline: 'Power, Wi-Fi, rent, EMI',
  },
  Shopping: {
    key: 'Shopping',
    label: 'Shopping',
    color: '#EC4899',
    softDark: 'rgba(236, 72, 153, 0.16)',
    softLight: 'rgba(236, 72, 153, 0.11)',
    glow: 'rgba(236, 72, 153, 0.24)',
    icon: ShoppingBag,
    tagline: 'Apparel, home, gadgets',
  },
  Health: {
    key: 'Health',
    label: 'Health',
    color: '#10B981',
    softDark: 'rgba(16, 185, 129, 0.16)',
    softLight: 'rgba(16, 185, 129, 0.11)',
    glow: 'rgba(16, 185, 129, 0.24)',
    icon: HeartPulse,
    tagline: 'Meds, clinic, lab, gym',
  },
  Education: {
    key: 'Education',
    label: 'Education',
    color: '#8B5CF6',
    softDark: 'rgba(139, 92, 246, 0.18)',
    softLight: 'rgba(139, 92, 246, 0.11)',
    glow: 'rgba(139, 92, 246, 0.24)',
    icon: GraduationCap,
    tagline: 'Courses, books, fees',
  },
  Entertainment: {
    key: 'Entertainment',
    label: 'Entertainment',
    color: '#F43F5E',
    softDark: 'rgba(244, 63, 94, 0.16)',
    softLight: 'rgba(244, 63, 94, 0.11)',
    glow: 'rgba(244, 63, 94, 0.24)',
    icon: Film,
    tagline: 'Movies, games, events',
  },
  Other: {
    key: 'Other',
    label: 'Other',
    color: '#D97706',
    softDark: 'rgba(217, 119, 6, 0.16)',
    softLight: 'rgba(217, 119, 6, 0.12)',
    glow: 'rgba(217, 119, 6, 0.22)',
    icon: Package,
    tagline: 'Tips, charity, misc',
  },
};

export const EXAMPLE_CHIPS = [
  'paid 250 auto to bus stand',
  'swiggy biryani 320',
  'bescom eb bill 1450',
  'dolo 650 syrup 180',
  'padam ticket 260',
  'wifi 799',
  'amzn shoes 1.5k',
];

export const SURPRISE_NOTES = [
  'paid 250 auto to bus stand',
  'tea kadai evening chai 30',
  'current bill kattinen online 1100',
  'zomato biryni orderd 280',
  'marundhu vaanginen medical shop 340',
  'bookmyshow movie ticket two 560',
  'myntra running shoes 2.5k',
  'udemy python course sale 449',
  'hp petrol pump scooty fuel 350',
  'kovil undiyal donation 101',
  'xerox spiral binding project 160',
  'apollo pharmacy dolo 650 180',
  'jiofiber broadband monthly 825',
  'caramel popcorn tub theatre 320',
  'saapadu 150 hotel afternoon',
  'dress eduthen textile showroom 1850',
  'fastag toll recharge 500',
  'blood test cbc thyroid lab 950',
];

export function formatINR(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '₹0';
  }
  const num = Number(value);
  const hasDecimals = Math.abs(num - Math.round(num)) > 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(num);
}

export function formatPct(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '0%';
  }
  return `${(Number(value) * 100).toFixed(digits)}%`;
}

export function getCategoryMeta(category) {
  return CATEGORIES[category] || CATEGORIES.Other;
}

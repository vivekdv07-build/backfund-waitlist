// Shared constants, field allowlists, and exact wording from the Matchroom v6 waitlist page.
// Both the React frontend and Vercel API validation import from this single source of truth.

export const CONSENT_VERSION = '2026-12-v6';

export const ROLES = ['Business owner', 'Investor'];

export const SECTOR_OPTIONS = [
  'Healthcare and pharma',
  'Manufacturing',
  'Retail and consumer',
  'Food and agriculture',
  'Technology and software',
  'Education',
  'Logistics and distribution',
  'Financial services',
  'Other'
];

export const INVESTOR_SECTOR_OPTIONS = [
  'Healthcare and pharma',
  'Manufacturing',
  'Retail and consumer',
  'Food and agriculture',
  'Technology and software',
  'Education',
  'Logistics and distribution',
  'Financial services',
  'Open to any sector',
  'Other'
];

export const BUSINESS_STAGE_OPTIONS = [
  'Pre-seed',
  'Seed',
  'Series A',
  'Series B',
  'Series C or later'
];

export const INVESTOR_STAGE_OPTIONS = [
  'Pre-seed',
  'Seed',
  'Series A',
  'Series B',
  'Series C or later',
  'Open to any stage'
];

export const AMOUNT_OPTIONS = [
  'Under ₹1 lakh',
  '₹1–5 lakh',
  '₹5–10 lakh',
  '₹10–25 lakh',
  '₹25–50 lakh',
  '₹50 lakh – ₹1 crore',
  '₹1–5 crore',
  '₹5–10 crore',
  'Above ₹10 crore'
];

export const FUNDING_SEARCH_NOW_OPTIONS = [
  'Asking friends, family or my own network',
  'Approaching investors directly',
  'Through a CA, banker or consultant',
  'Using another platform',
  'I haven’t started yet',
  'Other'
];

export const HARDEST_PART_OPTIONS = [
  'Finding investors who suit my business',
  'Getting any reply',
  'Knowing who is genuine',
  'Not knowing what investors look for',
  'Other'
];

export const INVESTOR_TYPE_OPTIONS = [
  'Angel investor',
  'Venture capital fund',
  'Family office',
  'High-net-worth individual',
  'Other'
];

export const DEAL_SOURCES_NOW_OPTIONS = [
  'Personal network and referrals',
  'Events and pitch days',
  'Other platforms',
  'Businesses approach me directly',
  'I’m not actively looking right now',
  'Other'
];

export const BIGGEST_PROBLEM_OPTIONS = [
  'Hard to tell who is genuine',
  'Wrong sector or stage for me',
  'Too many pitches that don’t fit',
  'Not enough information to decide',
  'Other'
];

export const MIN_BEFORE_BY_ROLE = {
  'Business owner': 10,
  Investor: 5
};

export const PRIVACY_REQUEST_TYPES = [
  { value: 'access', label: 'Request access to my waitlist details' },
  { value: 'export', label: 'Request a copy (export) of my waitlist details' },
  { value: 'correction', label: 'Correct or update my waitlist details' },
  { value: 'deletion', label: 'Delete my waitlist details' },
  { value: 'withdrawal', label: 'Withdraw consent or unsubscribe' }
];

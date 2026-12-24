import type { ReportReason } from '@/src/types/chat';

export const APP_CONFIG = {
  name: 'STRANGER',
  tagline: 'A conversation can start anywhere.',
  maxMessageLength: 1000,
  guidelinesStorageKey: 'stranger.guidelines_accepted.v1',
  routes: {
    home: '/',
    match: '/match',
    chat: '/chat',
    privacy: '/privacy',
    terms: '/terms',
  },
  assets: {
    heroConversation: '/src/assets/images/hero_conversation_light_1798088656847.jpg',
    privacyLayers: '/src/assets/images/privacy_frosted_layers_1798088656079.jpg',
  },
} as const;

export const REPORT_REASONS: ReadonlyArray<{
  value: ReportReason;
  label: string;
  description: string;
}> = [
  {
    value: 'harassment',
    label: 'Harassment or abuse',
    description: 'Threats, hate speech, bullying, or targeted hostility.',
  },
  {
    value: 'spam',
    label: 'Spam or solicitation',
    description: 'Repeated promotional links, scams, or automated bot messages.',
  },
  {
    value: 'inappropriate_content',
    label: 'Inappropriate content',
    description: 'Explicit, illegal, or unsafe text content.',
  },
  {
    value: 'privacy_risk',
    label: 'Personal data or doxxing',
    description: 'Attempting to share or pressure you into sharing private details.',
  },
  {
    value: 'other',
    label: 'Other guideline issue',
    description: 'Another behavior that disrupts a respectful conversation.',
  },
];

export const COMMUNITY_GUIDELINES_SUMMARY = [
  'Treat the person on the other side with basic respect.',
  'Never share personal contact details, addresses, passwords, or financial information.',
  'No harassment, hate speech, explicit material, or unsolicited links.',
  'Use Leave Chat or Report at any time if a conversation stops feeling safe.',
] as const;

export const STATUS_META = {
  idle: {
    label: 'Ready to match',
    shortLabel: 'Idle',
    description: 'Start searching whenever you are ready for a one-to-one text conversation.',
  },
  searching: {
    label: 'Searching for a stranger',
    shortLabel: 'Searching',
    description: 'Looking for someone available to join a private text session.',
  },
  match_found: {
    label: 'Match found',
    shortLabel: 'Match found',
    description: 'Someone is ready. Preparing your temporary conversation room.',
  },
  connecting: {
    label: 'Connecting securely',
    shortLabel: 'Connecting',
    description: 'Establishing a direct text channel with your match.',
  },
  connected: {
    label: 'Connected',
    shortLabel: 'Connected',
    description: 'Your private one-to-one conversation is live.',
  },
  cancelled: {
    label: 'Search cancelled',
    shortLabel: 'Cancelled',
    description: 'No stranger was notified. Start again whenever you like.',
  },
  failed: {
    label: 'Connection failed',
    shortLabel: 'Failed',
    description: 'We could not establish the connection right now. Please try again.',
  },
  reconnecting: {
    label: 'Reconnecting',
    shortLabel: 'Reconnecting',
    description: 'Connection briefly dropped. Attempting to restore your conversation.',
  },
} as const;

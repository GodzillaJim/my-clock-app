import type { AppSettings } from '@/features/timer/types';

/** The three layouts, as Settings and the welcome screen offer them. */
export const LAYOUTS: { value: AppSettings['layout']; name: string; description: string }[] = [
  { value: 'zen', name: 'Zen', description: 'just the timer' },
  { value: 'dashboard', name: 'Dashboard', description: 'timer, tools and today' },
  { value: 'commandCenter', name: 'Command Center', description: 'timer, plan and today' },
];

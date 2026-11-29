import React, { useState } from 'react';
import { Box, Button, FormControlLabel, Radio, RadioGroup, Typography } from '@mui/material';
import type { AppSettings } from '@/features/timer/types';
import { LAYOUTS } from '@/features/layouts';
import { motion, typography, fullHeight } from '@/theme/tokens';
import { Key } from './Key';

interface WelcomeScreenProps {
  settings: AppSettings;
  /** Called with the chosen layout; may be slow, since it saves. */
  onDone: (layout: AppSettings['layout']) => void | Promise<void>;
}

/**
 * The first launch: what to know before the first session, and a choice of
 * layout. Shown once, in place of the timer.
 */
export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ settings, onDone }) => {
  const [layout, setLayout] = useState(settings.layout);
  const [saving, setSaving] = useState(false);

  const points: { title: string; body: React.ReactNode }[] = [
    {
      title: 'Pick a length and start.',
      body: `A long session is split into ${settings.focusDuration}-minute focus blocks with a ${settings.shortBreakDuration}-minute break between them. You can change both in Settings.`,
    },
    {
      title: 'Closing the window doesn’t stop the timer.',
      body: 'Focus Sessions keeps running in the tray, next to the clock. To quit, right-click its icon and choose Quit.',
    },
    {
      title: 'Your keyboard is enough.',
      body: (
        <>
          <Key>Space</Key> starts and pauses. <Key>Ctrl</Key> <Key>Shift</Key> <Key>Alt</Key>{' '}
          <Key>S</Key> starts focus from any app. <Key>?</Key> lists the rest.
        </>
      ),
    },
  ];

  const finish = async () => {
    setSaving(true);
    try {
      await onDone(layout);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box
      component="main"
      aria-labelledby="welcome-heading"
      sx={{
        minHeight: fullHeight,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: 4,
        py: 4,
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 560, animation: motion.enter }}>
        <Typography
          id="welcome-heading"
          variant="h4"
          component="h1"
          sx={{ fontFamily: typography.displayFamily, fontWeight: 600, mb: 1 }}
        >
          Welcome to Focus Sessions
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
          A quiet timer for focused work.
        </Typography>

        <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 2.5 }}>
          {points.map((point, index) => (
            <Box
              component="li"
              key={point.title}
              sx={{ display: 'grid', gridTemplateColumns: '2rem 1fr', columnGap: 1 }}
            >
              <Typography
                aria-hidden="true"
                sx={{
                  ...typography.label,
                  color: 'primary.main',
                  fontVariantNumeric: 'tabular-nums',
                  pt: '3px',
                }}
              >
                {String(index + 1).padStart(2, '0')}
              </Typography>
              <Box>
                <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.25 }}>
                  {point.title}
                </Typography>
                <Typography
                  variant="body2"
                  component="div"
                  sx={{
                    color: 'text.secondary',
                    lineHeight: 1.75,
                    textWrap: 'pretty',
                    '& kbd': { verticalAlign: 'baseline', height: '1.25rem' },
                  }}
                >
                  {point.body}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>

        <Box sx={{ mt: 4, pt: 3, borderTop: (t) => `1px solid ${t.tokens.line.subtle}` }}>
          <Typography id="layout-heading" variant="body1" sx={{ mb: 0.5 }}>
            <Box component="span" sx={{ fontWeight: 600 }}>
              Choose a layout.
            </Box>{' '}
            <Box component="span" sx={{ color: 'text.secondary' }}>
              You can switch any time in Settings.
            </Box>
          </Typography>
          <RadioGroup
            aria-labelledby="layout-heading"
            value={layout}
            onChange={(_, value) => setLayout(value as AppSettings['layout'])}
          >
            {LAYOUTS.map(({ value, name, description }) => (
              <FormControlLabel
                key={value}
                value={value}
                control={<Radio size="small" />}
                label={
                  <>
                    {name}
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {`: ${description}`}
                    </Box>
                  </>
                }
              />
            ))}
          </RadioGroup>
        </Box>

        <Button variant="contained" size="large" onClick={finish} disabled={saving} sx={{ mt: 4 }}>
          Get started
        </Button>
      </Box>
    </Box>
  );
};

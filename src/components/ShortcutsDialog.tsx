import React from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import { SHORTCUT_GROUPS } from '@/features/shortcuts';

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

/** One key, drawn like a keycap. */
const Key: React.FC<{ children: string }> = ({ children }) => (
  <Box
    component="kbd"
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: '1.75rem',
      height: '1.375rem',
      px: 0.75,
      borderRadius: 1,
      border: (t) => `1px solid ${t.tokens.line.default}`,
      borderBottomWidth: 2,
      backgroundColor: (t) => t.tokens.surface.card,
      fontFamily: 'inherit',
      fontSize: '0.75rem',
      fontWeight: 600,
      color: 'text.primary',
    }}
  >
    {children}
  </Box>
);

/** Every keyboard shortcut in one list, opened with `?`. */
export const ShortcutsDialog: React.FC<ShortcutsDialogProps> = ({ open, onClose }) => (
  <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
    <DialogTitle sx={{ pb: 0.5 }}>Keyboard shortcuts</DialogTitle>
    <DialogContent>
      {SHORTCUT_GROUPS.map((group) => (
        <Box component="section" key={group.title} sx={{ mt: 2 }}>
          <Typography
            variant="subtitle2"
            component="h3"
            sx={{ color: 'text.secondary', fontWeight: 600, mb: 0.5 }}
          >
            {group.title}
          </Typography>
          <Box component="dl" sx={{ m: 0 }}>
            {group.shortcuts.map((shortcut) => (
              <Box
                key={shortcut.action}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                  py: 0.5,
                  borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
                }}
              >
                <Typography component="dt" variant="body2">
                  {shortcut.action}
                  {shortcut.note && (
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {` (${shortcut.note})`}
                    </Box>
                  )}
                </Typography>
                <Box component="dd" sx={{ m: 0, display: 'flex', gap: 0.5, flexShrink: 0 }}>
                  {shortcut.keys.map((key) => (
                    <Key key={key}>{key}</Key>
                  ))}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2, pt: 0 }}>
      <Button onClick={onClose}>Close</Button>
    </DialogActions>
  </Dialog>
);

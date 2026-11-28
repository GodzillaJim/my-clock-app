import React from 'react';
import { Box } from '@mui/material';

/** One key, drawn like a keycap. */
export const Key: React.FC<{ children: string }> = ({ children }) => (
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

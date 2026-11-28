import React, { useId } from 'react';
import { Box, Typography } from '@mui/material';

/** A titled group of setting rows. */
export const SettingGroup: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <Box component="section" sx={{ '& + &': { mt: 4 } }}>
    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600, mb: 0.5 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

interface SettingRowProps {
  label: string;
  description?: string;
  /** Renders the control, given ids that name it and describe it. */
  children: (ids: { labelId: string; descriptionId?: string }) => React.ReactNode;
  disabled?: boolean;
}

/**
 * One setting: what it is on the left, its control on the right, rows divided
 * by a hairline. The control receives ids for `aria-labelledby` and
 * `aria-describedby`, so each control is named by its row.
 */
export const SettingRow: React.FC<SettingRowProps> = ({
  label,
  description,
  children,
  disabled,
}) => {
  const id = useId();
  const labelId = `${id}-label`;
  const descriptionId = description ? `${id}-description` : undefined;
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 3,
        py: 1.75,
        borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Box sx={{ minWidth: 0, maxWidth: '60ch' }}>
        <Typography id={labelId} variant="body2" sx={{ fontWeight: 500 }}>
          {label}
        </Typography>
        {description && (
          <Typography
            id={descriptionId}
            variant="caption"
            component="p"
            sx={{ color: 'text.secondary', mt: 0.25 }}
          >
            {description}
          </Typography>
        )}
      </Box>
      <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        {children({ labelId, descriptionId })}
      </Box>
    </Box>
  );
};

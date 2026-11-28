import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  Typography,
  ToggleButtonGroup,
  ToggleButton,
  Stack,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs, { Dayjs } from 'dayjs';
import {
  ChallengeDurationPreset,
  createChallengeDays,
  ChallengeStatus,
  ChallengeDay,
} from '@/features/timer/types';
import { createLogger } from '@/services/logger';

const log = createLogger('CreateChallengeDialog');

interface CreateChallengeDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (challenge: {
    name: string;
    description?: string;
    startDate: string;
    endDate: string;
    durationDays: number;
    status: ChallengeStatus;
    days: ChallengeDay[];
  }) => Promise<void>;
}

export const CreateChallengeDialog: React.FC<CreateChallengeDialogProps> = ({
  open,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [durationType, setDurationType] = useState<ChallengeDurationPreset>(30);
  const [startDate, setStartDate] = useState<Dayjs>(dayjs());
  const [customEndDate, setCustomEndDate] = useState<Dayjs>(dayjs().add(30, 'day'));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getEndDate = (): Dayjs => {
    if (durationType === 'custom') {
      return customEndDate;
    }
    return startDate.add(durationType - 1, 'day');
  };

  const getDurationDays = (): number => {
    if (durationType === 'custom') {
      return customEndDate.diff(startDate, 'day') + 1;
    }
    return durationType;
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const start = startDate.format('YYYY-MM-DD');
      const end = getEndDate().format('YYYY-MM-DD');

      await onSubmit({
        name: name.trim(),
        description: description.trim() || undefined,
        startDate: start,
        endDate: end,
        durationDays: getDurationDays(),
        status: ChallengeStatus.ACTIVE,
        days: createChallengeDays(start, end),
      });

      handleClose();
    } catch (error) {
      log.error('Failed to create challenge:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setName('');
    setDescription('');
    setDurationType(30);
    setStartDate(dayjs());
    setCustomEndDate(dayjs().add(30, 'day'));
    onClose();
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle>New challenge</DialogTitle>

        <DialogContent>
          <Stack spacing={3} sx={{ mt: 1 }}>
            <TextField
              fullWidth
              label="What will you do each day?"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Write every morning"
              error={!name.trim() && name !== ''}
              helperText={!name.trim() && name !== '' ? 'Give it a short name.' : ''}
            />

            <TextField
              fullWidth
              multiline
              rows={2}
              label="Why it matters (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A sentence to come back to on a hard day"
            />

            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Length
              </Typography>
              <ToggleButtonGroup
                value={durationType}
                exclusive
                onChange={(_, value) => value && setDurationType(value)}
                fullWidth
                size="small"
              >
                <ToggleButton value={7}>7 days</ToggleButton>
                <ToggleButton value={30}>30 days</ToggleButton>
                <ToggleButton value={90}>90 days</ToggleButton>
                <ToggleButton value="custom">Choose dates</ToggleButton>
              </ToggleButtonGroup>
            </Box>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <DatePicker
                label="Starts"
                format="MMM D, YYYY"
                value={startDate}
                onChange={(value) => value && setStartDate(value)}
                slotProps={{ textField: { fullWidth: true, size: 'small' } }}
              />

              {durationType === 'custom' ? (
                <DatePicker
                  label="Ends"
                  format="MMM D, YYYY"
                  value={customEndDate}
                  onChange={(value) => value && setCustomEndDate(value)}
                  minDate={startDate.add(1, 'day')}
                  slotProps={{ textField: { fullWidth: true, size: 'small' } }}
                />
              ) : (
                <TextField
                  fullWidth
                  size="small"
                  label="Ends"
                  value={getEndDate().format('MMM D, YYYY')}
                  disabled
                />
              )}
            </Box>

            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {getDurationDays()} days, from {startDate.format('MMM D')} to{' '}
              {getEndDate().format('MMM D, YYYY')}. You mark each day as done or missed.
            </Typography>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleClose} disabled={isSubmitting} sx={{ color: 'text.primary' }}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={isSubmitting || !name.trim()}
          >
            {isSubmitting ? 'Starting…' : 'Start challenge'}
          </Button>
        </DialogActions>
      </Dialog>
    </LocalizationProvider>
  );
};

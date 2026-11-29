import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Tabs,
  Tab,
  Menu,
  MenuItem,
  Skeleton,
  TextField,
  ToggleButtonGroup,
  ToggleButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import { Add, ArrowBack } from '@mui/icons-material';
import {
  Challenge,
  ChallengeStatus,
  ChallengeDay,
  ChallengeDayStatus,
} from '@/features/timer/types';
import { services } from '@/services/domain';
import type { NewChallenge } from '@/services/domain/challenges';
import { challengeSummary } from '@/features/stats/challengeCopy';
import { ChallengeCard } from './ChallengeCard';
import { ChallengeCalendar } from './ChallengeCalendar';
import { CreateChallengeDialog } from './CreateChallengeDialog';
import dayjs from 'dayjs';
import { createLogger } from '@/services/logger';

const log = createLogger('ChallengesView');

const isFinished = (c: Challenge) =>
  c.status === ChallengeStatus.COMPLETED || c.status === ChallengeStatus.FAILED;

/**
 * Challenges: a promise to yourself for a number of days. The list, one
 * challenge's calendar with day marking, and creating and deleting them.
 */
export const ChallengesView: React.FC = () => {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Challenge | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; challenge: Challenge } | null>(null);
  const [toDelete, setToDelete] = useState<Challenge | null>(null);
  const [day, setDay] = useState<ChallengeDay | null>(null);
  const [dayStatus, setDayStatus] = useState<ChallengeDayStatus>(ChallengeDayStatus.PENDING);
  const [dayNote, setDayNote] = useState('');

  const load = async () => {
    try {
      const list = await services.challenges.list();
      setChallenges(list);
      // The open challenge follows too: it may have been marked elsewhere
      setSelected((open) => (open ? (list.find((c) => c.id === open.id) ?? null) : open));
    } catch (error) {
      log.error('Failed to load challenges:', error);
    } finally {
      setLoading(false);
    }
  };

  // Loads now, and again whenever a challenge changes (here or in today's check-ins)
  useEffect(() => {
    void load();
    return services.challenges.onChange(() => void load());
  }, []);

  const create = async (challenge: NewChallenge) => {
    await services.challenges.create(challenge);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    await services.challenges.remove(toDelete.id);
    if (selected?.id === toDelete.id) setSelected(null);
    setToDelete(null);
  };

  const openDay = (d: ChallengeDay) => {
    setDay(d);
    setDayStatus(d.status === ChallengeDayStatus.PENDING ? ChallengeDayStatus.COMPLETED : d.status);
    setDayNote(d.note || '');
  };

  const saveDay = async () => {
    if (!day || !selected) return;
    await services.challenges.markDay(
      selected.id,
      day.date,
      dayStatus,
      dayNote.trim() || undefined,
    );
    setDay(null);
    setDayNote('');
  };

  const active = challenges.filter((c) => c.status === ChallengeStatus.ACTIVE);
  const finished = challenges.filter(isFinished);
  const shown = [active, finished, challenges][tab];

  const deleteDialog = (
    <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} maxWidth="xs" fullWidth>
      <DialogTitle>Delete “{toDelete?.name}”?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Its days and notes are removed too. This can't be undone.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => setToDelete(null)} sx={{ color: 'text.primary' }}>
          Keep it
        </Button>
        <Button variant="contained" color="error" onClick={confirmDelete}>
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );

  if (selected) {
    return (
      <Box sx={{ width: '100%', maxWidth: 600 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => {
            setSelected(null);
            setDay(null);
          }}
          sx={{ ml: -1, mb: 2, color: 'text.secondary' }}
        >
          All challenges
        </Button>
        <Typography variant="h5" component="h2">
          {selected.name}
        </Typography>
        {selected.description && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            {selected.description}
          </Typography>
        )}
        <Typography variant="body1" sx={{ mt: 2, mb: 3 }}>
          {challengeSummary(selected)}
        </Typography>

        <ChallengeCalendar days={selected.days} selectedDate={day?.date} onDayClick={openDay} />

        {day && (
          <Box
            component="section"
            aria-labelledby="mark-day-heading"
            sx={{
              mt: 3,
              p: 2,
              borderRadius: 3,
              border: (t) => `1px solid ${t.tokens.line.default}`,
              backgroundColor: (t) => t.tokens.surface.card,
            }}
          >
            <Typography id="mark-day-heading" variant="subtitle2" component="h3" gutterBottom>
              {dayjs(day.date).format('dddd, MMMM D')}
            </Typography>
            <ToggleButtonGroup
              value={dayStatus}
              exclusive
              size="small"
              aria-labelledby="mark-day-heading"
              onChange={(_, value: ChallengeDayStatus | null) => value && setDayStatus(value)}
              sx={{ mb: 2 }}
            >
              <ToggleButton value={ChallengeDayStatus.COMPLETED} sx={{ px: 2 }}>
                Done
              </ToggleButton>
              <ToggleButton value={ChallengeDayStatus.FAILED} sx={{ px: 2 }}>
                Missed
              </ToggleButton>
              <ToggleButton value={ChallengeDayStatus.SKIPPED} sx={{ px: 2 }}>
                Skipped
              </ToggleButton>
            </ToggleButtonGroup>
            <TextField
              fullWidth
              size="small"
              label="Note (optional)"
              value={dayNote}
              onChange={(e) => setDayNote(e.target.value)}
              placeholder="How did it go?"
              sx={{ mb: 2 }}
            />
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
              <Button onClick={() => setDay(null)} sx={{ color: 'text.primary' }}>
                Cancel
              </Button>
              <Button variant="contained" onClick={saveDay}>
                Save
              </Button>
            </Box>
          </Box>
        )}

        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 3 }}>
          {dayjs(selected.startDate).format('MMM D')} to{' '}
          {dayjs(selected.endDate).format('MMM D, YYYY')}
        </Typography>
        {deleteDialog}
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', maxWidth: 600 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h5" component="h2">
          Challenges
        </Typography>
        <Button startIcon={<Add />} variant="contained" onClick={() => setCreateOpen(true)}>
          New challenge
        </Button>
      </Box>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }} aria-label="Challenges">
        <Tab label={`Active (${active.length})`} />
        <Tab label={`Finished (${finished.length})`} />
        <Tab label="All" />
      </Tabs>

      {loading ? (
        <Box aria-busy="true" sx={{ pt: 2 }}>
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="rounded" height={4} sx={{ my: 1.5, maxWidth: 360 }} />
          <Skeleton variant="text" width="30%" />
        </Box>
      ) : shown.length === 0 ? (
        <Box sx={{ py: 4, maxWidth: 440 }}>
          {tab === 0 ? (
            <>
              <Typography variant="body1" gutterBottom>
                No challenge running.
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                A challenge is a promise to yourself for a set number of days, like writing every
                morning for 30 days. Mark each day as you go.
              </Typography>
            </>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Challenges you finish will appear here.
            </Typography>
          )}
        </Box>
      ) : (
        <Box component="ul" sx={{ m: 0, p: 0 }}>
          {shown.map((challenge) => (
            <ChallengeCard
              key={challenge.id}
              challenge={challenge}
              onClick={() => setSelected(challenge)}
              onMenuClick={(e) => setMenu({ anchor: e.currentTarget, challenge })}
            />
          ))}
        </Box>
      )}

      <CreateChallengeDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={create}
      />

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setToDelete(menu!.challenge);
            setMenu(null);
          }}
          sx={{ color: 'error.main' }}
        >
          Delete…
        </MenuItem>
      </Menu>
      {deleteDialog}
    </Box>
  );
};

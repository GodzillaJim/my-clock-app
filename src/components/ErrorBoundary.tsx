import React from 'react';
import { Box, Button, CssBaseline, ThemeProvider, Typography } from '@mui/material';
import { createLogger } from '@/services/logger';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { typography, fullHeight } from '@/theme/tokens';

const log = createLogger('ErrorBoundary');

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Called once per caught error, after it is logged (e.g. to save timer progress). */
  onError?: (error: Error) => void;
  /** Offer "Try again", which re-renders the children. Off when retrying cannot help. */
  allowRetry?: boolean;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render errors below it, logs them, and shows a recovery screen
 * instead of a blank window.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    log.error('Render error:', error, info.componentStack ?? '');
    try {
      this.props.onError?.(error);
    } catch (handlerError) {
      log.error('Error handler failed:', handlerError);
    }
  }

  private retry = () => this.setState({ error: null });

  private reload = () => window.location.reload();

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <CrashScreen
        error={error}
        onRetry={this.props.allowRetry === false ? undefined : this.retry}
        onReload={this.reload}
      />
    );
  }
}

interface CrashScreenProps {
  error: Error;
  onRetry?: () => void;
  onReload: () => void;
}

function CrashScreen({ error, onRetry, onReload }: CrashScreenProps) {
  // Rendered outside the app's ThemeProvider (the boundary wraps it), so it brings its own,
  // following the Windows light or dark setting
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return (
    <ThemeProvider theme={buildAppTheme({ theme: 'system' }, prefersDark)}>
      <CssBaseline />
      <Box
        role="alert"
        sx={{
          minHeight: fullHeight,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          maxWidth: 520,
          mx: 'auto',
          p: 4,
        }}
      >
        <Typography variant="h5" component="h1" gutterBottom>
          Something went wrong
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          Your session is safe: its progress was saved, and a running timer keeps going while this
          screen is up. Reloading the app usually fixes this.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1.5, mt: 3 }}>
          <Button variant="contained" onClick={onReload}>
            Reload app
          </Button>
          {onRetry && (
            <Button onClick={onRetry} sx={{ color: 'text.primary' }}>
              Try again
            </Button>
          )}
        </Box>
        <Box
          component="details"
          sx={{ mt: 4, color: 'text.secondary', '& summary': { cursor: 'pointer' } }}
        >
          <Typography component="summary" variant="caption">
            Technical details (also in the app log)
          </Typography>
          <Typography
            variant="caption"
            component="code"
            sx={{
              display: 'block',
              mt: 1,
              fontFamily: typography.monoFamily,
              wordBreak: 'break-word',
            }}
          >
            {error.message}
          </Typography>
        </Box>
      </Box>
    </ThemeProvider>
  );
}

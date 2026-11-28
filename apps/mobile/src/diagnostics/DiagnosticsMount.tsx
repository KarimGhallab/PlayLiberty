import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  SessionStatus,
  useSessionStore
} from '../auth/sessionStore/sessionStore';
import { diagnostics } from './diagnostics';
import { installGlobalFailureCapture } from './globalFailureCapture/installGlobalFailureCapture/installGlobalFailureCapture';
import { routeTemplate } from './routeTemplate';

/* Headless diagnostics: it mounts the one runtime and renders nothing. */
export default function DiagnosticsMount() {
  const status = useSessionStore(state => state.status);
  const segments = useSegments();

  useEffect(() => {
    diagnostics.setRoute(routeTemplate(segments));
  }, [segments]);

  useEffect(
    () =>
      installGlobalFailureCapture({
        enabled: !__DEV__,
        reporter: diagnostics
      }),
    []
  );

  useEffect(() => {
    void diagnostics.capturePendingExit();
  }, []);

  useEffect(() => {
    if (status !== SessionStatus.SignedIn) {
      return;
    }

    void diagnostics.drain();

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void diagnostics.drain();
      }
    });

    return () => subscription.remove();
  }, [status]);

  return null;
}

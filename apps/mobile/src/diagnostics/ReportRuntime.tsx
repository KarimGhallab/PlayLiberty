import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  SessionStatus,
  useSessionStore
} from '../auth/sessionStore/sessionStore';
import {
  capturePendingApplicationExit,
  failureReporter,
  reportUploader
} from './clientReportRuntime';
import { installGlobalFailureCapture } from './globalFailureCapture/installGlobalFailureCapture/installGlobalFailureCapture';
import { reportTrail } from './reportTrail/ReportTrail';
import { routeTemplate } from './routeTemplate';

/* Headless diagnostics: it wires capture and upload, and renders nothing. */
export default function ReportRuntime() {
  const status = useSessionStore(state => state.status);
  const segments = useSegments();

  useEffect(() => {
    reportTrail.setRoute(routeTemplate(segments));
  }, [segments]);

  useEffect(
    () =>
      installGlobalFailureCapture({
        enabled: !__DEV__,
        reporter: failureReporter
      }),
    []
  );

  useEffect(() => {
    void capturePendingApplicationExit();
  }, []);

  useEffect(() => {
    if (status !== SessionStatus.SignedIn) {
      return;
    }

    void reportUploader.drain();

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void reportUploader.drain();
      }
    });

    return () => subscription.remove();
  }, [status]);

  return null;
}

import { useI18n } from '@playliberty/i18n';

import { problemSentence } from '../../api/problem/problem';
import styles from './ReadFailure.module.scss';

/*
 * A blocking read that failed, and the one way back: the sentence the problem
 * maps to, and a retry that refetches the failed read, never a reload.
 */

interface ReadFailureProps {
  /** The fallback sentence, shown when the error maps to no problem sentence. */
  readonly message: string;
  /** The failed read's error; its problem feeds the sentence when it is an
   * `ApiError`.
   */
  readonly error: unknown;
  /** Refetch the read that failed. Never a reload: the one read, one press. */
  readonly onRetry: () => void;
  readonly retrying?: boolean;
}

export default function ReadFailure({
  message,
  error,
  onRetry,
  retrying = false
}: ReadFailureProps) {
  const { t } = useI18n();

  return (
    <div className={styles.readFailure} role="alert">
      <p className={styles.readFailure__say}>
        {problemSentence(t, error) ?? message}
      </p>
      <button
        type="button"
        className={styles.readFailure__retry}
        onClick={onRetry}
        disabled={retrying}
        aria-busy={retrying ? true : undefined}>
        {retrying ? t('readFailure.retrying') : t('readFailure.retry')}
      </button>
    </div>
  );
}

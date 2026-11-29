import {
  IconCopy,
  IconRotate,
  IconScissorsOff,
  IconTrash
} from '@tabler/icons-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useI18n } from '@playliberty/i18n';
import type { TrackAction, TrackActionKey } from '@playliberty/library';

import Sheet from '../../../shared/components/Sheet/Sheet';
import {
  fontFamily,
  tokenColor,
  tokenLength,
  touchTarget
} from '../../../shared/styles/tokens/tokens';

const ICONS = {
  copy: IconCopy,
  retry: IconRotate,
  fetchWhole: IconScissorsOff,
  remove: IconTrash
} as const;

export type TrackActionRow = TrackAction & { readonly disabled?: boolean };

export interface TrackActionsSheetProps {
  readonly trackTitle: string | null;
  readonly actions: readonly TrackActionRow[];
  /* The reason the locked rows cannot run; drawn under them. */
  readonly lockedReason?: string | null;
  readonly onSelect: (key: TrackActionKey) => void;
  readonly onClose: () => void;
  readonly onExited?: () => void;
}

/* One sheet per track's actions; the caller owns the access and item model. */
export default function TrackActionsSheet({
  trackTitle,
  actions,
  lockedReason = null,
  onSelect,
  onClose,
  onExited
}: TrackActionsSheetProps) {
  const { t } = useI18n();

  return (
    <Sheet
      visible={trackTitle !== null}
      title={trackTitle ?? ''}
      onRequestClose={onClose}
      onExited={onExited}
      closeLabel={t('common.close')}
      testID="track-actions-sheet"
      backdropTestID="track-actions-backdrop">
      {actions.map((action, index) => {
        const Icon = ICONS[action.key];
        const destructive = action.key === 'remove';
        const disabled = action.disabled === true;
        const color = disabled
          ? tokenColor('control-disabled-fg')
          : destructive
            ? tokenColor('tone-failed')
            : tokenColor('ink');

        return (
          <Pressable
            key={action.key}
            testID={`track-action-${action.key}`}
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            disabled={disabled}
            style={({ pressed }) => [
              styles.row,
              index < actions.length - 1 && styles.rule,
              disabled && styles.disabled,
              pressed && styles.pressed
            ]}
            onPress={() => onSelect(action.key)}>
            <Icon size={tokenLength('icon-md')} color={color} />
            <Text
              style={[
                styles.label,
                destructive && !disabled && styles.destructive,
                disabled && styles.disabledLabel
              ]}>
              {t(action.label)}
            </Text>
          </Pressable>
        );
      })}
      {lockedReason === null ? null : (
        <Text testID="track-actions-locked" style={styles.lockedReason}>
          {lockedReason}
        </Text>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokenLength('space-3')
  },
  rule: {
    borderBottomWidth: 1,
    borderBottomColor: tokenColor('line')
  },
  pressed: {
    backgroundColor: tokenColor('surface-raised')
  },
  label: {
    color: tokenColor('ink'),
    fontFamily,
    fontSize: tokenLength('text-md')
  },
  destructive: {
    color: tokenColor('tone-failed')
  },
  lockedReason: {
    color: tokenColor('emphasis'),
    fontFamily,
    fontSize: tokenLength('text-xs'),
    paddingVertical: tokenLength('space-2')
  },
  disabled: {
    opacity: 0.8
  },
  disabledLabel: {
    color: tokenColor('control-disabled-fg')
  }
});

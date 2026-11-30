import {
  IconPlayerSkipBack,
  IconPlayerSkipForward
} from '@tabler/icons-react-native';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type GestureResponderHandlers,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { endpoints } from '@playliberty/contracts';
import { useI18n } from '@playliberty/i18n';
import type {
  PlayerCoverFields,
  PlayerCoverSelection
} from '@playliberty/ui-foundation';
import {
  PlayerCoverFailure,
  nextPlayerCoverFailure,
  playerCoverKey,
  selectPlayerCover
} from '@playliberty/ui-foundation';

import { useReduceMotion } from '../../shared/a11y/useReduceMotion/useReduceMotion';
import AppImage from '../../shared/components/AppImage';
import Notice from '../../shared/components/Notice/Notice';
import PlayPauseGlyph, {
  type PlayPauseGlyphHandle
} from '../../shared/components/PlayPauseGlyph';
import PressableScale from '../../shared/components/PressableScale/PressableScale';
import { sleeveColor } from '../../shared/styles/sleeve';
import { lineHeightFor, useTextScale } from '../../shared/styles/textMetrics';
import {
  barScrimOpacity,
  barVeilOpacity,
  fontFamily,
  tokenColor,
  tokenLength,
  tokenNumber,
  tokenWeight,
  touchTarget
} from '../../shared/styles/tokens/tokens';

import {
  type CredentialedAddress,
  mediaAddress
} from '../../api/credentialed/credentialed';
import type { ApiConfig } from '../../auth/useApiConfig/useApiConfig';
import { currentTrack, usePlayerStore } from '../playback/playback';
import {
  usePlayerBarHeight,
  useSetPlayerBarHeight
} from '../playerBarSize/PlayerBarSizeContext';
import { playerBarHeight } from '../playerBarSize/playerBarSize';
import type { PlayerTrack } from '../playerTrack';
import Artwork from './Artwork';
import SeekBar, { type SeekBarProps } from './SeekBar';
import { MAX_BAR_TEXT_SCALE } from './barTextScale';
import { swipeMotion } from './swipeMotion';

/*
 * The player bar: absent at rest, persistent across routes once playback
 * exists. A swipe moves the queue, the neighbouring bar following the finger.
 */

export interface PlayerBarProps {
  readonly config: ApiConfig | null;
}

interface BarState {
  readonly track: PlayerTrack;
  readonly playlistId: string | null;
  readonly playlistName: string | null;
  readonly playlistCoverUpdatedAt: string | null;
  readonly playlistCoverTrackId: string | null;
  readonly isPlaying: boolean;
  readonly hasNext: boolean;
  readonly previousId: string | null;
  readonly nextId: string | null;
  readonly queueLabel: string;
  readonly queueIndex: number;
  readonly queueLength: number;
  readonly previousTrack: PlayerTrack | null;
  readonly nextTrack: PlayerTrack | null;
  readonly setPlaying: (playing: boolean) => void;
  readonly beginScrub: () => void;
  readonly endScrub: () => void;
  readonly skipPrevious: () => void;
  readonly skipNext: () => void;
  readonly play: (trackId: string) => void;
  readonly seekToFraction: (fraction: number) => void;
  readonly seekBy: (seconds: number) => void;
}

interface BarView {
  readonly track: PlayerTrack;
  readonly playlistId: string | null;
  readonly playlistName: string | null;
  readonly playlistCoverUpdatedAt: string | null;
  readonly playlistCoverTrackId: string | null;
  readonly isPlaying: boolean;
  readonly queueLabel: string;
}

function useBarState(): BarState | null {
  const currentId = usePlayerStore(state => state.currentId);
  const track = usePlayerStore(currentTrack);
  const playlistId = usePlayerStore(state => state.queueKey);
  const playlistName = usePlayerStore(state => state.playlistName);
  const playlistCoverUpdatedAt = usePlayerStore(
    state => state.playlistCoverUpdatedAt
  );
  const playlistCoverTrackId = usePlayerStore(
    state => state.playlistCoverTrackId
  );
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const setPlaying = usePlayerStore(state => state.setPlaying);
  const beginScrub = usePlayerStore(state => state.beginScrub);
  const endScrub = usePlayerStore(state => state.endScrub);
  const queue = usePlayerStore(state => state.queue);
  const skipNext = usePlayerStore(state => state.skipNext);
  const skipPrevious = usePlayerStore(state => state.skipPrevious);
  const play = usePlayerStore(state => state.play);
  const seekToFraction = usePlayerStore(state => state.seekToFraction);
  const seekBy = usePlayerStore(state => state.seekBy);

  if (currentId === null || track === undefined) {
    return null;
  }

  const index = queue.findIndex(track => track.id === currentId);
  const previousTrack = index > 0 ? (queue[index - 1] ?? null) : null;
  const nextTrack = index >= 0 ? (queue[index + 1] ?? null) : null;

  return {
    track,
    playlistId,
    playlistName,
    playlistCoverUpdatedAt,
    playlistCoverTrackId,
    isPlaying,
    hasNext: nextTrack !== null,
    previousId: previousTrack?.id ?? null,
    nextId: nextTrack?.id ?? null,
    queueLabel: index >= 0 ? `${index + 1}/${queue.length}` : '',
    queueIndex: index,
    queueLength: queue.length,
    previousTrack,
    nextTrack,
    setPlaying,
    beginScrub,
    endScrub,
    skipPrevious,
    skipNext,
    play,
    seekToFraction,
    seekBy
  };
}

function currentView(bar: BarState): BarView {
  return {
    track: bar.track,
    playlistId: bar.playlistId,
    playlistName: bar.playlistName,
    playlistCoverUpdatedAt: bar.playlistCoverUpdatedAt,
    playlistCoverTrackId: bar.playlistCoverTrackId,
    isPlaying: bar.isPlaying,
    queueLabel: bar.queueLabel
  };
}

function neighbourView(
  bar: BarState,
  track: PlayerTrack | null,
  offset: number
): BarView | null {
  if (track === null) {
    return null;
  }

  return {
    track,
    playlistId: bar.playlistId,
    playlistName: bar.playlistName,
    playlistCoverUpdatedAt: bar.playlistCoverUpdatedAt,
    playlistCoverTrackId: bar.playlistCoverTrackId,
    isPlaying: bar.isPlaying,
    queueLabel: `${bar.queueIndex + offset + 1}/${bar.queueLength}`
  };
}

/** The one player chain: the playlist's images, then the playing track. */
function coverFields(view: BarView): PlayerCoverFields {
  return {
    coverUpdatedAt: view.playlistCoverUpdatedAt,
    coverTrackId: view.playlistCoverTrackId,
    playingTrackId: view.track.id,
    playingTrackHasThumbnail: view.track.thumbnailPath !== null
  };
}

function coverAddress(
  config: ApiConfig | null,
  view: BarView,
  selection: PlayerCoverSelection
): CredentialedAddress | null {
  if (config === null) {
    return null;
  }

  if (selection.level === 'custom' && view.playlistId !== null) {
    const source = mediaAddress(config, endpoints.playlistCover, {
      playlistId: view.playlistId
    });

    return selection.version === null
      ? source
      : {
          ...source,
          uri: `${source.uri}?v=${encodeURIComponent(selection.version)}`
        };
  }

  if (selection.level === 'track' && view.playlistCoverTrackId !== null) {
    return mediaAddress(config, endpoints.trackThumbnail, {
      trackId: view.playlistCoverTrackId
    });
  }

  if (selection.level === 'playing' && view.track.thumbnailPath !== null) {
    return mediaAddress(config, endpoints.trackThumbnail, {
      trackId: view.track.id
    });
  }

  return null;
}

interface StepButtonProps {
  readonly direction: 'previous' | 'next';
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly size?: number;
}

function StepButton({
  direction,
  label,
  onPress,
  disabled = false,
  size = touchTarget
}: StepButtonProps) {
  const Glyph =
    direction === 'previous' ? IconPlayerSkipBack : IconPlayerSkipForward;

  return (
    <PressableScale
      testID={direction === 'previous' ? 'player-previous' : 'player-next'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={size < touchTarget ? (touchTarget - size) / 2 : 0}
      onPress={onPress}
      style={[
        styles.step,
        { width: size, height: size },
        disabled && styles.stepDisabled
      ]}>
      <Glyph
        size={tokenLength('icon-md')}
        color={disabled ? tokenColor('control-disabled-fg') : tokenColor('ink')}
      />
    </PressableScale>
  );
}

function PlayOrb({
  isPlaying,
  title,
  onToggle,
  size
}: {
  readonly isPlaying: boolean;
  readonly title: string;
  readonly onToggle: () => void;
  readonly size: number;
}) {
  const { t } = useI18n();
  const glyph = useRef<PlayPauseGlyphHandle>(null);

  return (
    <PressableScale
      testID="player-toggle"
      accessibilityRole="button"
      accessibilityLabel={
        isPlaying
          ? t('playerBar.pauseNamed', { title })
          : t('playerBar.playNamed', { title })
      }
      hitSlop={(touchTarget - size > 0 ? touchTarget - size : 0) / 2 + 4}
      onPress={() => {
        glyph.current?.morphTo(!isPlaying);
        onToggle();
      }}
      style={[
        styles.orb,
        { width: size, height: size, borderRadius: size / 2 }
      ]}>
      <PlayPauseGlyph
        ref={glyph}
        playing={isPlaying}
        size={size * 0.5}
        color={tokenColor('bg')}
      />
    </PressableScale>
  );
}

/* A title wider than the bar travels past it, then starts again from a second
 * copy placed after the gap, so the reset never shows. */
function Title({ view }: { readonly view: BarView }) {
  const titleMarquee = {
    speed: 40,
    hold: 1400,
    gap: tokenLength('space-6')
  };
  const scale = useTextScale(MAX_BAR_TEXT_SCALE);
  const reduceMotion = useReduceMotion();
  const scrollX = useRef(new Animated.Value(0)).current;
  const [viewportWidth, setViewportWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const copyWidth = Math.ceil(textWidth);
  const overflowing = viewportWidth > 0 && textWidth > viewportWidth + 1;
  const scrolling = overflowing && !reduceMotion;
  const titleStyle = [
    styles.title,
    { lineHeight: lineHeightFor('text-md', 'leading-tight', scale) }
  ];

  useEffect(() => {
    scrollX.setValue(0);

    if (!scrolling) {
      return;
    }

    const distance = copyWidth + titleMarquee.gap;
    const loop = Animated.loop(
      Animated.timing(scrollX, {
        toValue: -distance,
        duration: Math.round((distance / titleMarquee.speed) * 1000),
        delay: titleMarquee.hold,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    loop.start();

    return () => loop.stop();
  }, [copyWidth, scrollX, scrolling, view.track.id]);

  return (
    <View
      testID="player-title-viewport"
      style={styles.titleViewport}
      onLayout={event => setViewportWidth(event.nativeEvent.layout.width)}>
      <ScrollView
        horizontal
        scrollEnabled={false}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.titleMeasure}>
        <Text
          testID="player-title-measure"
          maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
          style={titleStyle}
          onLayout={event => setTextWidth(event.nativeEvent.layout.width)}>
          {view.track.title}
        </Text>
      </ScrollView>
      {scrolling ? (
        <Animated.View
          style={[styles.titleTrack, { transform: [{ translateX: scrollX }] }]}>
          <Text
            testID="player-title"
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
            style={[titleStyle, { width: copyWidth }]}>
            {view.track.title}
          </Text>
          <View style={styles.titleGap} />
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
            style={[titleStyle, { width: copyWidth }]}>
            {view.track.title}
          </Text>
        </Animated.View>
      ) : (
        <Text
          testID="player-title"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
          style={titleStyle}>
          {view.track.title}
        </Text>
      )}
    </View>
  );
}

function Meta({ view }: { readonly view: BarView }) {
  const scale = useTextScale(MAX_BAR_TEXT_SCALE);

  return (
    <View style={styles.meta}>
      {view.playlistName === null ? null : (
        <Text
          testID="player-playlist"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
          style={[
            styles.playlist,
            { lineHeight: lineHeightFor('text-xs', 'leading-normal', scale) }
          ]}>
          {view.playlistName}
        </Text>
      )}
      <Text
        testID="player-queue"
        maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
        style={[
          styles.count,
          { lineHeight: lineHeightFor('text-xs', 'leading-normal', scale) }
        ]}>
        {view.queueLabel}
      </Text>
    </View>
  );
}

/* The art and the words are one door into the queue's playlist, whose list
 * lands on the playing row. A bare queue has no door. */
function BarIdentity({
  config,
  view
}: {
  readonly config: ApiConfig | null;
  readonly view: BarView;
}) {
  const { t } = useI18n();
  const body = (
    <>
      <Artwork
        config={config}
        track={view.track}
        size={tokenLength('space-9') - tokenLength('space-1')}
        radius={tokenLength('space-2')}
      />
      <View style={styles.identity}>
        <Title view={view} />
        <Meta view={view} />
      </View>
    </>
  );

  if (view.playlistId === null) {
    return <View style={styles.identityGroup}>{body}</View>;
  }

  const playlistId = view.playlistId;

  return (
    <Pressable
      testID="player-open-playlist"
      accessibilityRole="button"
      accessibilityLabel={t('playerBar.openPlaylist', {
        name: view.playlistName ?? '',
        position: view.queueLabel
      })}
      onPress={() =>
        router.navigate({
          pathname: '/playlists/[playlistId]',
          params: { playlistId }
        })
      }
      style={styles.identityGroup}>
      {body}
    </Pressable>
  );
}

/* The one subscription to the position: only this rail repaints on a tick. */
function LiveSeekBar(props: Omit<SeekBarProps, 'positionSeconds'>) {
  const positionSeconds = usePlayerStore(state => state.positionSeconds);

  return <SeekBar {...props} positionSeconds={positionSeconds} />;
}

interface BarPageProps {
  readonly config: ApiConfig | null;
  readonly bar: BarState;
  readonly view: BarView;
  readonly translateX: Animated.Value | Animated.AnimatedAddition;
  readonly interactive: boolean;
  readonly onHeight?: (height: number) => void;
  readonly panHandlers?: GestureResponderHandlers;
}

function BarPage({
  config,
  bar,
  view,
  translateX,
  interactive,
  onHeight,
  panHandlers
}: BarPageProps) {
  const { t } = useI18n();
  const fields = coverFields(view);
  const coverKey = playerCoverKey(fields);
  const [failure, setFailure] = useState(PlayerCoverFailure.None);
  const selection = selectPlayerCover(fields, failure);
  const cover = coverAddress(config, view, selection);
  const base =
    view.playlistId === null
      ? tokenColor('surface-raised')
      : sleeveColor(view.playlistId);
  useEffect(() => {
    setFailure(PlayerCoverFailure.None);
  }, [coverKey]);

  return (
    <Animated.View
      testID={interactive ? 'player-bar-capsule' : undefined}
      onLayout={event => onHeight?.(event.nativeEvent.layout.height)}
      pointerEvents={interactive ? 'auto' : 'none'}
      importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!interactive}
      {...panHandlers}
      style={[
        styles.capsule,
        { backgroundColor: base, transform: [{ translateX }] }
      ]}>
      {cover !== null ? (
        <>
          <AppImage
            testID="player-cover-veil"
            source={cover}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, styles.veilImage]}
            onError={() =>
              setFailure(previous =>
                nextPlayerCoverFailure(selection.level, previous)
              )
            }
          />
          <View style={[StyleSheet.absoluteFill, styles.veilScrim]} />
        </>
      ) : null}
      <View style={styles.top}>
        <BarIdentity config={config} view={view} />
        <PlayOrb
          isPlaying={view.isPlaying}
          title={view.track.title}
          onToggle={() => bar.setPlaying(!view.isPlaying)}
          size={tokenLength('space-7') + 8}
        />
      </View>
      <View style={styles.bottom}>
        <StepButton
          direction="previous"
          label={t('playerBar.previousNamed', { title: view.track.title })}
          onPress={bar.skipPrevious}
          size={tokenLength('space-7') + 8}
        />
        <View style={styles.rail}>
          {interactive ? (
            <LiveSeekBar
              key={view.track.id}
              durationSeconds={view.track.durationSeconds}
              onSeekStart={bar.beginScrub}
              onSeekEnd={bar.endScrub}
              onSeek={bar.seekToFraction}
              onSeekBy={bar.seekBy}
            />
          ) : (
            <SeekBar
              key={view.track.id}
              durationSeconds={view.track.durationSeconds}
              positionSeconds={0}
              onSeekStart={bar.beginScrub}
              onSeekEnd={bar.endScrub}
              onSeek={bar.seekToFraction}
              onSeekBy={bar.seekBy}
            />
          )}
        </View>
        <StepButton
          direction="next"
          label={t('playerBar.nextNamed', { title: view.track.title })}
          onPress={bar.skipNext}
          disabled={!bar.hasNext}
          size={tokenLength('space-7') + 8}
        />
      </View>
    </Animated.View>
  );
}

type SwipeDirection = 'previous' | 'next';

const gestureGutter = tokenLength('space-6');

export default function PlayerBar({ config }: PlayerBarProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bar = useBarState();
  const publishedHeight = usePlayerBarHeight();
  const setBarHeight = useSetPlayerBarHeight();
  const reduceMotion = useReduceMotion();
  const swipe = useRef(new Animated.Value(0)).current;
  const [direction, setDirection] = useState<SwipeDirection | null>(null);
  const playbackFailureId = usePlayerStore(state => state.playbackFailureId);
  const dismissPlaybackFailure = usePlayerStore(
    state => state.dismissPlaybackFailure
  );
  const backgroundNotice = usePlayerStore(state => state.backgroundNotice);
  const dismissBackgroundNotice = usePlayerStore(
    state => state.dismissBackgroundNotice
  );

  /* The reset waits for the new track to render, so the deck never rests on the
   * outgoing content for a frame after the swap. */
  useEffect(() => {
    swipe.setValue(0);
    setDirection(current => (current === null ? current : null));
  }, [bar?.track.id, swipe]);

  const previousId = bar?.previousId ?? null;
  const nextId = bar?.nextId ?? null;
  const play = bar?.play;

  /* The capsule, the 4pt bottom offset, the 2pt gap above it and the gesture
   * gutter the screens must pay too. */
  const publishHeight = useCallback(
    (height: number) => setBarHeight(height + 6 + gestureGutter),
    [setBarHeight]
  );

  const previousView =
    bar !== null ? neighbourView(bar, bar.previousTrack, -1) : null;
  const nextView = bar !== null ? neighbourView(bar, bar.nextTrack, 1) : null;
  const incoming =
    direction === 'previous'
      ? previousView
      : direction === 'next'
        ? nextView
        : null;

  const settleBack = useCallback((): void => {
    if (reduceMotion) {
      swipe.setValue(0);
      setDirection(null);
      return;
    }

    /* The incoming page stays mounted while the deck retracts, so it leaves
     * with the current one; a superseded spring reports unfinished. */
    Animated.spring(swipe, {
      toValue: 0,
      speed: 18,
      bounciness: 0,
      useNativeDriver: true
    }).start(({ finished }) => {
      if (finished) {
        setDirection(null);
      }
    });
  }, [reduceMotion, swipe]);

  const complete = useCallback(
    (trackId: string, toValue: number): void => {
      if (play === undefined) {
        return;
      }

      if (reduceMotion) {
        play(trackId);
        return;
      }

      Animated.timing(swipe, {
        toValue,
        duration: swipeMotion.duration,
        easing: Easing.bezier(...swipeMotion.curve),
        useNativeDriver: true
      }).start(({ finished }) => {
        if (finished) {
          play(trackId);
        }
      });
    },
    [play, reduceMotion, swipe]
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 12 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.3,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_event, gesture) => {
          /* Reduced motion cuts the queue change; the deck does not follow the
           * finger across a page to show it. */
          if (reduceMotion) {
            return;
          }

          const directionNow: SwipeDirection =
            gesture.dx > 0 ? 'previous' : 'next';
          const allowed =
            directionNow === 'previous' ? previousId !== null : nextId !== null;

          if (!allowed) {
            const resisted = gesture.dx * 0.045;
            swipe.setValue(Math.max(-28, Math.min(28, resisted)));
            return;
          }

          swipe.setValue(Math.max(-width, Math.min(width, gesture.dx)));

          if (Math.abs(gesture.dx) > 6) {
            setDirection(current =>
              current === directionNow ? current : directionNow
            );
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          const directionNow: SwipeDirection =
            gesture.dx > 0 ? 'previous' : 'next';
          const trackId = directionNow === 'previous' ? previousId : nextId;
          const committed =
            trackId !== null &&
            (Math.abs(gesture.dx) > width * 0.26 ||
              (Math.abs(gesture.vx) > 0.4 && Math.abs(gesture.dx) > 24));

          if (committed && trackId !== null) {
            complete(trackId, directionNow === 'previous' ? width : -width);
            return;
          }

          settleBack();
        },
        onPanResponderTerminate: settleBack
      }),
    [complete, nextId, previousId, reduceMotion, settleBack, swipe, width]
  );

  if (bar === null) {
    return null;
  }

  const failureTitle =
    playbackFailureId === bar.track.id ? bar.track.title : null;

  return (
    <>
      <View
        testID="player-bar"
        pointerEvents="box-none"
        style={[
          styles.deck,
          {
            bottom: insets.bottom + 4 + gestureGutter,
            height: publishedHeight - 6 - gestureGutter
          }
        ]}>
        {incoming === null ? null : (
          <BarPage
            config={config}
            bar={bar}
            view={incoming}
            translateX={Animated.add(
              swipe,
              direction === 'previous' ? -width : width
            )}
            interactive={false}
          />
        )}
        <BarPage
          config={config}
          bar={bar}
          view={currentView(bar)}
          translateX={swipe}
          interactive
          onHeight={publishHeight}
          panHandlers={pan.panHandlers}
        />
      </View>
      {failureTitle !== null ? (
        <Notice
          message={t('playerBar.failed', { title: failureTitle })}
          detail={t('playerBar.failedDetail')}
          onDismiss={dismissPlaybackFailure}
          bottomOffset={publishedHeight + tokenLength('space-2')}
        />
      ) : backgroundNotice ? (
        <Notice
          message={t('playerBar.notificationRefused')}
          onDismiss={dismissBackgroundNotice}
          bottomOffset={publishedHeight + tokenLength('space-2')}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  deck: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: tokenNumber('z-player')
  },
  capsule: {
    position: 'absolute',
    left: tokenLength('space-2'),
    right: tokenLength('space-2'),
    bottom: 0,
    overflow: 'hidden',
    elevation: tokenNumber('z-player') + 2,
    minHeight: playerBarHeight - 6,
    gap: tokenLength('space-1'),
    paddingHorizontal: tokenLength('space-3'),
    paddingVertical: tokenLength('space-1'),
    borderRadius: tokenLength('space-3'),
    borderWidth: 1,
    borderColor: tokenColor('line')
  },
  veilImage: {
    opacity: barVeilOpacity
  },
  veilScrim: {
    backgroundColor: tokenColor('bg'),
    opacity: barScrimOpacity
  },
  top: {
    minHeight: tokenLength('space-9'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokenLength('space-3')
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokenLength('space-1')
  },
  rail: {
    flex: 1
  },
  identity: {
    flex: 1,
    gap: 2
  },
  identityGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    gap: tokenLength('space-3')
  },
  titleViewport: {
    width: '100%',
    overflow: 'hidden'
  },
  titleMeasure: {
    position: 'absolute',
    left: 0,
    right: 0,
    opacity: 0
  },
  titleTrack: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  titleGap: {
    width: tokenLength('space-6')
  },
  title: {
    color: tokenColor('ink'),
    fontFamily,
    fontSize: tokenLength('text-md'),
    fontWeight: tokenWeight('weight-semibold')
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokenLength('space-1')
  },
  playlist: {
    flexShrink: 1,
    color: tokenColor('muted-on-art'),
    fontFamily,
    fontSize: tokenLength('text-xs')
  },
  count: {
    color: tokenColor('accent-on-art'),
    fontFamily,
    fontSize: tokenLength('text-xs'),
    fontWeight: tokenWeight('weight-semibold')
  },
  step: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokenLength('radius-chip')
  },
  stepDisabled: {
    opacity: tokenNumber('opacity-disabled')
  },
  orb: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokenColor('accent')
  }
});

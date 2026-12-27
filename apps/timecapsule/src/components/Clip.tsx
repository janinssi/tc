import { cached } from '../lib/files';
import type { Playback } from '@timecapsule/core';
import { Button, colors, fonts, Notice, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../lib/app';
import { AiBadge } from './common';

function RealClip({ url }: { url: string }) {
  // Keep the first link: a refreshed signature must not restart the video.
  const [source] = useState(url);
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });
  // Native controls give play, pause, scrubbing and fullscreen with screen-reader support.
  return <VideoView player={player} style={styles.media} nativeControls contentFit="contain" />;
}

/** Demo backend only: a gentle zoom on the photo. Clearly labelled, never presented as AI video. */
function SimulatedClip({ playback }: { playback: Playback }) {
  const { t } = useApp();
  const total = playback.duration_seconds * 1000;
  const progress = useRef(new Animated.Value(0)).current;
  const position = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const id = progress.addListener(({ value }) => (position.current = value));
    return () => {
      progress.removeListener(id);
      progress.stopAnimation();
    };
  }, [progress]);

  function toggle() {
    if (playing) {
      progress.stopAnimation();
      setPlaying(false);
      return;
    }
    if (done) {
      progress.setValue(0);
      position.current = 0;
      setDone(false);
    }
    setPlaying(true);
    Animated.timing(progress, {
      toValue: 1,
      duration: total * (1 - position.current),
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      setPlaying(false);
      setDone(true);
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.media}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            still ? null : { transform: [{ scale: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.1, 1.04] }) }] },
          ]}
        >
          <Image source={cached(playback.poster_url)} style={StyleSheet.absoluteFill} contentFit="contain" />
        </Animated.View>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{t('previewSimulated')}</Text>
        </View>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
      <Button kind="secondary" label={playing ? `❚❚  ${t('pause')}` : done ? `↺  ${t('replay')}` : `▶  ${t('play')}`} onPress={toggle} />
    </View>
  );
}

export function Clip({ playback }: { playback: Playback }) {
  const { t } = useApp();
  return (
    <View style={{ gap: 10 }}>
      <AiBadge />
      {playback.url ? <RealClip url={playback.url} /> : <SimulatedClip playback={playback} />}
      {playback.url && playback.simulated ? <Notice tone="gold">{t('testVideo')}</Notice> : null}
      {playback.script_text ? (
        <View>
          <T v="label">{t('script')}</T>
          <T>“{playback.script_text}”</T>
        </View>
      ) : null}
      <T v="small">{t('aiDisclosure')}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  media: { width: '100%', aspectRatio: 4 / 3, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.wordmark },
  tag: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { color: colors.white, fontFamily: fonts.semi, fontSize: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.pill, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.gold },
});

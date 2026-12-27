import type { LocalFile } from '@timecapsule/api-client';
import { Button, Notice } from '@timecapsule/ui';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState } from 'react';
import { useApp } from '../lib/app';
import { describeFile } from '../lib/files';

export function Recorder({ label, onRecorded }: { label: string; onRecorded: (file: LocalFile) => void }) {
  const { t } = useApp();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      if (state.isRecording) {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        if (recorder.uri) onRecorded(await describeFile(recorder.uri));
        return;
      }
      const { granted } = await requestRecordingPermissionsAsync();
      setDenied(!granted);
      if (!granted) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setDenied(true);
    } finally {
      setBusy(false);
    }
  }

  const seconds = Math.floor(state.durationMillis / 1000);
  return (
    <>
      <Button
        kind={state.isRecording ? 'danger' : 'secondary'}
        label={state.isRecording ? `${t('stopRecording')} · ${seconds}s` : `🎙  ${label}`}
        onPress={() => void toggle()}
        busy={busy}
      />
      {denied ? <Notice tone="error">{t('err_permission')}</Notice> : null}
    </>
  );
}

export function AudioPreview({ uri }: { uri: string }) {
  const { t } = useApp();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  return (
    <Button
      kind="secondary"
      label={status.playing ? `❚❚  ${t('pause')}` : `▶  ${t('play')}`}
      onPress={() => {
        if (status.playing) return player.pause();
        if (status.didJustFinish || status.currentTime >= status.duration) void player.seekTo(0);
        player.play();
      }}
    />
  );
}

import { checkUpload, type UploadKind } from '@timecapsule/core';
import type { LocalFile } from '@timecapsule/api-client';
import { Button, Card, Check, Field, Notice, Screen, T } from '@timecapsule/ui';
import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AudioPreview, Recorder } from '../../src/components/audio';
import { useApp } from '../../src/lib/app';
import { useDraft } from '../../src/lib/draft';
import { describeFile } from '../../src/lib/files';
import type { Key } from '../../src/i18n';

const SAMPLES = [require('../../assets/samples/balcony.jpg'), require('../../assets/samples/beach.jpg')];

export default function ChooseMedia() {
  const { t } = useApp();
  const { draft, update } = useDraft();
  const [error, setError] = useState<Key | null>(null);

  function accept(kind: UploadKind, file: LocalFile, apply: () => void) {
    const problem = checkUpload(kind, file.mimeType, file.size);
    setError(problem ? `err_${problem}` : null);
    if (!problem) apply();
  }

  async function pickPhoto(fromCamera: boolean) {
    try {
      if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError('err_permission');
      // Re-encoding at 0.9 turns HEIC into JPEG and keeps most photos under the limit.
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.9,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      };
      const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      const file = await describeFile(asset.uri, asset.mimeType, asset.fileSize);
      accept('photo', file, () => update({ photo: file, photoRights: false }));
    } catch {
      setError('err_server');
    }
  }

  async function useSample(source: number) {
    try {
      const asset = await Asset.fromModule(source).downloadAsync();
      const file = await describeFile(asset.localUri ?? asset.uri, 'image/jpeg');
      accept('photo', file, () => update({ photo: file, photoRights: true }));
    } catch {
      setError('err_server');
    }
  }

  async function pickAudio() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const file = await describeFile(asset.uri, asset.mimeType, asset.size);
    accept('voice_reference', file, () => update({ voice: file, voiceRights: false }));
  }

  const ready = draft.photo && draft.photoRights && (!draft.voice || draft.voiceRights);

  return (
    <Screen
      footer={<Button label={t('continue')} disabled={!ready} onPress={() => router.push('/create/instructions')} />}
    >
      <T v="title">{t('chooseTitle')}</T>
      {error ? <Notice tone="error">{t(error)}</Notice> : null}
      <Card>
        {draft.photo ? (
          <>
            <Image source={{ uri: draft.photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18 }} contentFit="contain" />
            <Button kind="link" label={t('changePhoto')} onPress={() => update({ photo: null, photoRights: false })} />
            <Check label={t('photoRights')} checked={draft.photoRights} onChange={(photoRights) => update({ photoRights })} />
          </>
        ) : (
          <>
            <Button label={t('pickPhoto')} onPress={() => void pickPhoto(false)} />
            <Button kind="secondary" label={t('takePhoto')} onPress={() => void pickPhoto(true)} />
            <T v="small">{t('sample')}</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {SAMPLES.map((source, i) => (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${t('sample')} ${i + 1}`} style={{ flex: 1 }} onPress={() => void useSample(source)}>
                  <Image source={source} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Card>
      <Card>
        <T v="heading">{t('voiceTitle')}</T>
        <T v="small">{t('voiceBody')}</T>
        {draft.voice ? (
          <>
            <AudioPreview uri={draft.voice.uri} />
            <Check label={t('voiceRights')} checked={draft.voiceRights} onChange={(voiceRights) => update({ voiceRights })} />
            <Field label={t('speaker')} value={draft.speaker} onChangeText={(speaker) => update({ speaker })} maxLength={80} />
            <Button kind="link" label={t('removeAudio')} onPress={() => update({ voice: null, voiceRights: false, speaker: '' })} />
          </>
        ) : (
          <>
            <Recorder label={t('recordVoice')} onRecorded={(file) => accept('voice_reference', file, () => update({ voice: file, voiceRights: false }))} />
            <Button kind="secondary" label={t('pickAudio')} onPress={() => void pickAudio()} />
          </>
        )}
      </Card>
    </Screen>
  );
}

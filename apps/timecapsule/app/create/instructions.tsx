import { MAX_TITLE_LENGTH } from '@timecapsule/core';
import { Button, Card, Field, Screen, T } from '@timecapsule/ui';
import { Redirect, router } from 'expo-router';
import { PromptInput } from '../../src/components/PromptInput';
import { useApp } from '../../src/lib/app';
import { useDraft } from '../../src/lib/draft';

export default function Instructions() {
  const { t } = useApp();
  const { draft, update } = useDraft();
  if (!draft.photo) return <Redirect href="/create" />;

  return (
    <Screen
      footer={
        <Button label={t('continue')} disabled={!draft.prompt.trim() || !draft.title.trim()} onPress={() => router.push('/create/review')} />
      }
    >
      <T v="title">{t('instructionsTitle')}</T>
      <T v="small">{t('instructionsExample')}</T>
      <Card>
        <PromptInput
          value={draft.prompt}
          onChange={(prompt) => update({ prompt })}
          recording={draft.spoken}
          onRecording={(spoken) => update({ spoken })}
        />
      </Card>
      <Card>
        <Field label={t('title')} value={draft.title} onChangeText={(title) => update({ title })} placeholder={t('titlePlaceholder')} maxLength={MAX_TITLE_LENGTH} />
      </Card>
    </Screen>
  );
}

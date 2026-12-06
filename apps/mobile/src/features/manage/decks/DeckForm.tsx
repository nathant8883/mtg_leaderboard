/** Create / edit a deck (port of web's DeckForm) */
import type { CreateDeckRequest, DeckResponse } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { SegmentedControl } from '@/components/display/SegmentedControl';
import { TextField } from '@/components/display/TextField';
import { Button } from '@/components/ui';
import { ArtSelector } from '@/features/manage/decks/ArtSelector';
import { CommanderSearch } from '@/features/manage/decks/CommanderSearch';
import { ErrorText, FormScroll } from '@/features/manage/parts';
import { deckFormError } from '@/features/manage/validation';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'disabled', label: 'Disabled' },
] as const;

export function DeckForm({
  initial,
  submitLabel,
  saving,
  serverError,
  onSubmit,
  footer,
}: {
  initial?: DeckResponse;
  submitLabel: string;
  saving: boolean;
  serverError?: string | null;
  onSubmit: (body: CreateDeckRequest) => void;
  footer?: ReactNode;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [commander, setCommander] = useState(initial?.commander ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.commander_image_url ?? '');
  const [deckColors, setDeckColors] = useState<string[]>(initial?.colors ?? []);
  const [disabled, setDisabled] = useState(initial?.disabled ?? false);
  const [formError, setFormError] = useState<string | null>(null);
  const [artOpen, setArtOpen] = useState(false);

  const submit = () => {
    const error = deckFormError(name, commander);
    setFormError(error);
    if (error) return;
    onSubmit({
      name: name.trim(),
      commander: commander.trim(),
      commander_image_url: imageUrl || null,
      colors: deckColors,
      disabled,
    });
  };

  return (
    <FormScroll>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Atraxa Superfriends"
        editable={!saving}
        autoFocus={!initial}
        returnKeyType="next"
      />
      <CommanderSearch
        value={commander}
        disabled={saving}
        onChangeText={(text) => {
          // Art and colors belong to the picked card; the API fills them for typed names
          setCommander(text);
          setImageUrl('');
          setDeckColors([]);
        }}
        onSelect={(card) => {
          setCommander(card.name);
          const art = card.image_art_crop || card.image_normal;
          if (art) setImageUrl(art);
          setDeckColors(card.color_identity);
        }}
      />

      {!!imageUrl && (
        <Pressable
          onPress={() => setArtOpen(true)}
          disabled={saving || !commander.trim()}
          accessibilityRole="button"
          accessibilityLabel="Change artwork"
          style={({ pressed }) => [styles.preview, pressed && styles.pressed]}
        >
          <CommanderArt uri={imageUrl} deckColors={deckColors} width={96} height={72} />
          <View style={styles.previewInfo}>
            <Text style={styles.previewName} numberOfLines={2}>
              {commander}
            </Text>
            <ColorPips colors={deckColors} />
            <Text style={styles.changeArt}>Change Art</Text>
          </View>
        </Pressable>
      )}

      <SegmentedControl
        options={STATUS_OPTIONS}
        value={disabled ? 'disabled' : 'active'}
        onChange={(value) => setDisabled(value === 'disabled')}
      />

      <ErrorText>{formError ?? serverError}</ErrorText>
      <Button label={submitLabel} onPress={submit} loading={saving} />
      {footer}

      <ArtSelector
        commander={commander.trim()}
        currentImageUrl={imageUrl}
        visible={artOpen}
        onSelect={setImageUrl}
        onClose={() => setArtOpen(false)}
      />
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pressed: { opacity: 0.8 },
  previewInfo: { flex: 1, gap: spacing.xs },
  previewName: { color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  changeArt: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '600' },
});

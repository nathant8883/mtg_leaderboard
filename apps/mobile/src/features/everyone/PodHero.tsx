import type { PendingPodInvite } from '@podpal/api-client';
import { Image } from 'expo-image';
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, View, type StyleProp, type TextInput, type ViewStyle } from 'react-native';

import type { FanCard } from '@/features/everyone/hero';
import { useJoinByCode } from '@/features/everyone/PodSheets';
import { WIZARD_ART } from '@/features/launch/wizardArt';
import { useInviteAnswers } from '@/features/manage/pods/InviteList';
import { makeStyles, useTheme } from '@/theme';
import { alpha, Art, Button, elevationStyle, IconButton, Input, Knot, Ring, Text } from '@/ui';

export interface PodHeroProps {
  /** The hand behind the wizard (`fanCards`). */
  cards: readonly FanCard[];
  /** Pod invites waiting for this player: each leads, as its own card. */
  invites: readonly PendingPodInvite[];
  onStart: () => void;
  /** The invite code field, for How PodPal works' Join to focus. */
  codeRef?: Ref<ComponentRef<typeof TextInput>>;
  style?: StyleProp<ViewStyle>;
}

/**
 * The top of Everyone: the wizard in front of a hand of the most played commanders, "Start your
 * pod", then Start a pod and the invite code field. A waiting invite takes the lead, and Start a pod
 * steps down to secondary.
 */
export function PodHero({ cards, invites, onStart, codeRef, style }: PodHeroProps) {
  const styles = useStyles();
  const invited = invites.length > 0;
  return (
    <View style={[styles.hero, style]} testID="pod-hero">
      <Stage cards={cards} />
      <View style={styles.body}>
        <Text variant="displayL" align="center" accessibilityRole="header" style={styles.title}>
          Start your pod
        </Text>
        <View style={styles.go}>
          {invited ? (
            <>
              <Invites invites={invites} />
              <Button variant="secondary" icon="plus" block onPress={onStart} testID="everyone-start">
                Start a pod
              </Button>
            </>
          ) : (
            <>
              <Button icon="plus" iconSize={20} block onPress={onStart} style={styles.start} labelStyle={styles.startLabel} testID="everyone-start">
                Start a pod
              </Button>
              <CodeField codeRef={codeRef} />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

/** The hand of commander art, fanned about a point under it, with the wizard in front. */
function Stage({ cards }: { cards: readonly FanCard[] }) {
  const styles = useStyles();
  const { colors, name, radius } = useTheme();
  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {cards.map((card) => (
        <Art
          key={card.src}
          src={card.src}
          position={{ top: '22%', left: '50%' }}
          style={[styles.card, elevationStyle(name, 2), { transform: [{ rotate: `${card.angle}deg` }] }]}
        >
          <Ring color={colors.lineStrong} width={2} radius={radius.sm} />
        </Art>
      ))}
      <View pointerEvents="none" style={[styles.scrim, { backgroundImage: `linear-gradient(to bottom, ${alpha(colors.bgSurface, 0)}, ${colors.bgSurface})` }]} />
      <View style={styles.wizard}>
        <Image source={WIZARD_ART.base} style={StyleSheet.absoluteFill} contentFit="contain" />
        <Image source={WIZARD_ART.sparkles} style={StyleSheet.absoluteFill} contentFit="contain" />
      </View>
    </View>
  );
}

/** Each invite on its own card, outlined in the accent: the pod, who asked, Join and Decline. */
function Invites({ invites }: { invites: readonly PendingPodInvite[] }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const { join, turnDown, busy } = useInviteAnswers();
  return (
    <>
      {invites.map((invite) => (
        <View key={invite.id} style={styles.invite} testID="everyone-invite">
          <Ring color={colors.accent} width={1.5} radius={radius.md} />
          <Knot size={38} />
          <View style={styles.inviteWords}>
            <Text style={styles.inviteName} numberOfLines={1}>
              {invite.pod_name}
            </Text>
            {invite.inviter_name ? (
              <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                {invite.inviter_name}
              </Text>
            ) : null}
          </View>
          <Button disabled={busy} onPress={() => void join(invite)} accessibilityLabel={`Join ${invite.pod_name}`} style={styles.inviteJoin}>
            Join
          </Button>
          <IconButton icon="close" label={`Decline ${invite.pod_name}`} variant="plain" size="s" disabled={busy} onPress={() => turnDown(invite)} />
        </View>
      ))}
    </>
  );
}

/** The invite code, typed in one field; the arrow, or the keyboard's Go, joins. */
function CodeField({ codeRef }: { codeRef?: Ref<ComponentRef<typeof TextInput>> }) {
  const styles = useStyles();
  const { code, change, ready, joining, error, join } = useJoinByCode();
  return (
    <View style={styles.code}>
      <Input
        ref={codeRef}
        style={styles.codeBox}
        inputStyle={styles.codeText}
        accessibilityLabel="Invite code"
        placeholder="Invite code"
        value={code}
        onChangeText={change}
        invalid={error != null}
        editable={!joining}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="go"
        onSubmitEditing={() => void join()}
        testID="everyone-code"
        trailing={<IconButton icon="arrow" label="Join" variant="plain" size="s" iconSize={20} disabled={!ready || joining} onPress={() => void join()} style={styles.arrow} />}
      />
      {error ? (
        <Text variant="caption" color="signalLoss" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** The design's stage: 300 high, the hand's top 52 down, each card turned about a point 220 below its top. */
const CARD_W = 92;
const CARD_H = 128;
const WIZARD_W = 170;
const WIZARD_H = 178;

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  // Edge to edge, on the surface, a hairline under it
  hero: {
    marginHorizontal: -space.gutter,
    paddingBottom: 22,
    backgroundColor: colors.bgSurface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lineSubtle,
  },
  stage: { height: 300, overflow: 'hidden' },
  card: {
    position: 'absolute',
    left: '50%',
    top: 52,
    width: CARD_W,
    height: CARD_H,
    marginLeft: -CARD_W / 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.bgRaised,
    transformOrigin: `50% 220px`,
  },
  // A scrim off the art into the panel
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  wizard: { position: 'absolute', left: '50%', bottom: 18, width: WIZARD_W, height: WIZARD_H, marginLeft: -WIZARD_W / 2 },
  body: { paddingHorizontal: space.gutter },
  title: { marginBottom: 18 },
  go: { gap: 10 },
  start: { height: 56 },
  startLabel: { fontSize: 17 },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingLeft: 14,
    paddingRight: space[2],
    borderRadius: radius.md,
    backgroundColor: colors.bgRaised,
  },
  inviteWords: { flex: 1, minWidth: 0 },
  inviteName: { fontFamily: type.displayM.fontFamily, fontSize: 17, lineHeight: 20, color: colors.textPrimary },
  inviteJoin: { paddingHorizontal: space[5] },
  code: { gap: 6 },
  codeBox: { height: 52 },
  codeText: { letterSpacing: 1, fontVariant: ['tabular-nums'] },
  arrow: { marginRight: -6 },
}));

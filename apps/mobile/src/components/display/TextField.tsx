import { View, type TextInputProps } from 'react-native';

import { makeStyles } from '@/theme';
import { Input, TextField as KitTextField, Text } from '@/ui';

/**
 * A text input with an optional label above and error below, with the old props: `style`
 * is the text's, and `multiline` grows the box. New screens use `TextField` and `Input`
 * from the kit.
 */
export function TextField({ label, error, style, ...props }: TextInputProps & { label?: string; error?: string | null }) {
  const styles = useStyles();
  const box = props.multiline ? styles.tall : undefined;
  const text = [props.multiline && styles.tallText, style];

  if (label) return <KitTextField {...props} label={label} error={error} style={box} inputStyle={text} />;
  return (
    <View style={styles.field}>
      <Input {...props} invalid={!!error} style={box} inputStyle={text} accessibilityLabel={props.accessibilityLabel ?? props.placeholder} />
      {error ? (
        <Text variant="caption" color="signalLoss" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  // The kit field's own gap between its box and its message
  field: { gap: 6 },
  tall: { height: undefined, minHeight: space[12] * 2, alignItems: 'flex-start', paddingVertical: space[3] },
  tallText: { textAlignVertical: 'top' },
}));

import { Alert } from 'react-native';

/** Ask before a destructive action; `action` labels the destructive button */
export function confirmDestructive(title: string, action: string, onConfirm: () => void, message?: string) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

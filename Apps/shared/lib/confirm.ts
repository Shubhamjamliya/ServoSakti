import { Alert } from 'react-native';

/** Yes/No question before a destructive or paid action. Resolves true when the user confirms. */
export const confirm = (message: string, { title = 'Please confirm', ok = 'Yes', cancel = 'Cancel', destructive = false } = {}) =>
  new Promise<boolean>((resolve) => {
    Alert.alert(title, message, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });

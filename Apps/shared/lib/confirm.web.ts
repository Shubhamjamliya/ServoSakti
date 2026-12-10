// react-native-web's Alert does nothing, so the browser dialog is used on web.
export const confirm = (message: string, _opts: { title?: string; ok?: string; cancel?: string; destructive?: boolean } = {}) =>
  Promise.resolve(window.confirm(message));

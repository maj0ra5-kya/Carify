import * as AppleAuthentication from 'expo-apple-authentication';

/** Pulsante ufficiale "Continua con Apple" (richiesto dalle linee guida Apple) */
export function AppleButton({ onPress, height, radius }: { onPress: () => void; height: number; radius: number }) {
  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
      cornerRadius={radius}
      onPress={onPress}
      style={{ width: '100%', height }}
    />
  );
}

export interface PasswordResetNotification {
  to: string;
  name: string;
  username: string | null;
  token: string;
}

/** Envía al usuario el enlace para restablecer su contraseña. */
export interface IPasswordResetNotifier {
  send(notification: PasswordResetNotification): Promise<void>;
}

export const PASSWORD_RESET_NOTIFIER = Symbol('PASSWORD_RESET_NOTIFIER');

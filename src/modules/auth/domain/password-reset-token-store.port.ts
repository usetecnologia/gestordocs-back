/**
 * Tokens de un solo uso para restablecer la contraseña desde el enlace del correo.
 *
 * El token viaja en la URL, así que debe ser largo e imposible de adivinar. Quien lo guarde no
 * debe poder reconstruirlo: se almacena solo su hash.
 */
export interface IPasswordResetTokenStore {
  /**
   * Emite un token nuevo para el usuario e invalida el anterior, si lo hubiera. Devuelve `null`
   * si ya se emitió uno hace muy poco (enfriamiento contra envíos repetidos de correo).
   */
  issue(userId: string): Promise<string | null>;

  /** Canjea el token: devuelve el `userId` y lo invalida. `null` si no existe o venció. */
  consume(token: string): Promise<string | null>;
}

export const PASSWORD_RESET_TOKEN_STORE = Symbol('PASSWORD_RESET_TOKEN_STORE');

/** Vigencia del enlace del correo. La plantilla del correo dice "15 minutos". */
export const PASSWORD_RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

/** Tiempo mínimo entre dos solicitudes para la misma cuenta. */
export const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;

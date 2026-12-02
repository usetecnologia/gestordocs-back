import type { AuthCredentials } from './auth-credentials';

const PARTICIPANT_ROLE_CODE = 'PARTICIPANTE';
const ACTIVE_STATUS = 'ACTIVO';

/**
 * Solo el staff (admin, asesor, supervisor) entra con contraseña y puede restablecerla. Los
 * participantes entran por autologin o por la intranet y no tienen contraseña propia que recuperar.
 * La cuenta tiene que estar activa (igual que para iniciar sesión).
 */
export function canResetPassword(credentials: AuthCredentials): boolean {
  return (
    credentials.role.code !== PARTICIPANT_ROLE_CODE &&
    credentials.status === ACTIVE_STATUS
  );
}

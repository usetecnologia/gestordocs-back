import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { IAuthRepository, AUTH_REPOSITORY } from '../../domain/auth.repository';
import {
  IPasswordHasher,
  PASSWORD_HASHER,
} from '../../domain/password-hasher.port';
import { canResetPassword } from '../../domain/password-reset.policy';
import {
  IPasswordResetTokenStore,
  PASSWORD_RESET_TOKEN_STORE,
} from '../../domain/password-reset-token-store.port';

const INVALID_LINK_MESSAGE =
  'El enlace no es válido o ya venció. Solicita uno nuevo desde "¿Olvidaste tu contraseña?".';

/** Canjea el token del correo y guarda la nueva contraseña. El token sirve una sola vez. */
@Injectable()
export class ResetPasswordUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY) private readonly authRepository: IAuthRepository,
    @Inject(PASSWORD_RESET_TOKEN_STORE)
    private readonly tokenStore: IPasswordResetTokenStore,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: IPasswordHasher,
  ) {}

  async execute(token: string, newPassword: string): Promise<void> {
    const userId = await this.tokenStore.consume(token);
    if (!userId) throw new BadRequestException(INVALID_LINK_MESSAGE);

    // La cuenta pudo cambiar de rol o desactivarse entre el correo y el canje.
    const account = await this.authRepository.findById(userId);
    if (!account || !canResetPassword(account)) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }

    const passwordHash = await this.passwordHasher.hash(newPassword);
    await this.authRepository.updatePassword(userId, passwordHash);
  }
}

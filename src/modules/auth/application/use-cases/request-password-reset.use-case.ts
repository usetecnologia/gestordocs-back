import { Inject, Injectable, Logger } from '@nestjs/common';
import { IAuthRepository, AUTH_REPOSITORY } from '../../domain/auth.repository';
import type { AuthCredentials } from '../../domain/auth-credentials';
import { canResetPassword } from '../../domain/password-reset.policy';
import {
  IPasswordResetTokenStore,
  PASSWORD_RESET_TOKEN_STORE,
} from '../../domain/password-reset-token-store.port';
import {
  IPasswordResetNotifier,
  PASSWORD_RESET_NOTIFIER,
} from '../../domain/password-reset-notifier.port';

/**
 * Pide el enlace para restablecer la contraseña a partir del usuario o del correo.
 *
 * Nunca revela si la cuenta existe: el controlador responde siempre el mismo mensaje, y los
 * errores de envío se registran pero no se propagan. El correo va a la dirección guardada en la
 * cuenta, nunca a una que escriba quien hace la solicitud.
 */
@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    @Inject(AUTH_REPOSITORY) private readonly authRepository: IAuthRepository,
    @Inject(PASSWORD_RESET_TOKEN_STORE)
    private readonly tokenStore: IPasswordResetTokenStore,
    @Inject(PASSWORD_RESET_NOTIFIER)
    private readonly notifier: IPasswordResetNotifier,
  ) {}

  async execute(identifier: string): Promise<void> {
    const accounts = await this.findAccounts(identifier.trim());
    const eligible = accounts.filter(
      (account): account is AuthCredentials & { email: string } =>
        canResetPassword(account) && !!account.email,
    );

    for (const account of eligible) {
      await this.sendLink(account);
    }
  }

  /** Igual que el login: con `@` se busca por correo; si no, por usuario. */
  private async findAccounts(identifier: string): Promise<AuthCredentials[]> {
    if (!identifier) return [];
    if (identifier.includes('@'))
      return this.authRepository.findAllByEmail(identifier);
    const account = await this.authRepository.findByUsername(identifier);
    return account ? [account] : [];
  }

  private async sendLink(
    account: AuthCredentials & { email: string },
  ): Promise<void> {
    try {
      const token = await this.tokenStore.issue(account.id);
      if (!token) return;

      await this.notifier.send({
        to: account.email,
        name: account.person?.firstname ?? account.username ?? 'Hola',
        username: account.username,
        token,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el enlace de restablecimiento al usuario ${account.id}.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

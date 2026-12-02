import { Injectable } from '@nestjs/common';
import { envs } from '@config/envs';
import { ResendService } from '@shared/resend/resend.service';
import { recoveryPasswordTemplate } from '@shared/resend/templates/recovery-password.template';
import {
  IPasswordResetNotifier,
  PasswordResetNotification,
} from '../../domain/password-reset-notifier.port';
import { PASSWORD_RESET_TOKEN_TTL_MS } from '../../domain/password-reset-token-store.port';

const MS_PER_MINUTE = 60 * 1000;

@Injectable()
export class PasswordResetNotifierResend implements IPasswordResetNotifier {
  constructor(private readonly resend: ResendService) {}

  async send({
    to,
    name,
    username,
    token,
  }: PasswordResetNotification): Promise<void> {
    await this.resend.sendMail({
      to,
      subject: 'Restablecer tu contraseña — Sistema de documentos USE',
      html: recoveryPasswordTemplate({
        name,
        username,
        token,
        frontendUrl: envs.FRONTEND_URL,
        expiresInMinutes: PASSWORD_RESET_TOKEN_TTL_MS / MS_PER_MINUTE,
      }),
    });
  }
}

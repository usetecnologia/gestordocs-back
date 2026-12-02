import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from '@nestjs/cache-manager';
import { createHash, randomBytes } from 'crypto';
import {
  IPasswordResetTokenStore,
  PASSWORD_RESET_COOLDOWN_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from '../../domain/password-reset-token-store.port';

const TOKEN_BYTES = 32;

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

/**
 * Tres claves en Redis, todas con vencimiento:
 * - `pwdreset:token:<hash>`    → userId (lo que se canjea desde el enlace)
 * - `pwdreset:user:<userId>`   → hash del token vigente (para invalidar el anterior al emitir otro)
 * - `pwdreset:cooldown:<userId>` → marca de enfriamiento
 */
@Injectable()
export class PasswordResetTokenStoreRedis implements IPasswordResetTokenStore {
  private readonly tokenKey = (hash: string) => `pwdreset:token:${hash}`;
  private readonly userKey = (userId: string) => `pwdreset:user:${userId}`;
  private readonly cooldownKey = (userId: string) =>
    `pwdreset:cooldown:${userId}`;

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  async issue(userId: string): Promise<string | null> {
    if (await this.cache.get<string>(this.cooldownKey(userId))) return null;

    const previousHash = await this.cache.get<string>(this.userKey(userId));
    if (previousHash) await this.cache.del(this.tokenKey(previousHash));

    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const hash = sha256(token);

    await this.cache.set(
      this.tokenKey(hash),
      userId,
      PASSWORD_RESET_TOKEN_TTL_MS,
    );
    await this.cache.set(
      this.userKey(userId),
      hash,
      PASSWORD_RESET_TOKEN_TTL_MS,
    );
    await this.cache.set(
      this.cooldownKey(userId),
      '1',
      PASSWORD_RESET_COOLDOWN_MS,
    );

    return token;
  }

  async consume(token: string): Promise<string | null> {
    const hash = sha256(token);
    const userId = await this.cache.get<string>(this.tokenKey(hash));
    if (!userId) return null;

    await this.cache.del(this.tokenKey(hash));
    await this.cache.del(this.userKey(userId));
    return userId;
  }
}

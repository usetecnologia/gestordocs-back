import { BadRequestException } from '@nestjs/common';
import type { Cache } from '@nestjs/cache-manager';
import type { IAuthRepository } from '../../domain/auth.repository';
import type { AuthCredentials } from '../../domain/auth-credentials';
import type { IPasswordHasher } from '../../domain/password-hasher.port';
import type { IPasswordResetNotifier } from '../../domain/password-reset-notifier.port';
import { PasswordResetTokenStoreRedis } from '../../infrastructure/persistence/password-reset-token-store.redis';
import { RequestPasswordResetUseCase } from './request-password-reset.use-case';
import { ResetPasswordUseCase } from './reset-password.use-case';

/** Caché en memoria con la misma interfaz mínima que usa el store (get / set / del). */
function memoryCache(): Cache {
  const store = new Map<string, unknown>();
  return {
    get: jest.fn((key: string) => Promise.resolve(store.get(key))),
    set: jest.fn((key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve(value);
    }),
    del: jest.fn((key: string) => Promise.resolve(store.delete(key))),
  } as unknown as Cache;
}

function account(overrides: Partial<AuthCredentials> = {}): AuthCredentials {
  return {
    id: 'u-staff',
    username: 'jperez',
    email: 'jperez@workuse.com',
    passwordHash: 'old-hash',
    role: { id: 'r1', name: 'Asesor', code: 'ASESOR' },
    status: 'ACTIVO',
    person: {
      firstname: 'Juan',
      middlename: null,
      lastfathername: 'Pérez',
      lastmothername: null,
      phone: null,
      avatar: null,
      dni: null,
    },
    ...overrides,
  };
}

function setup(accounts: AuthCredentials[]) {
  const repo: jest.Mocked<IAuthRepository> = {
    findByEmail: jest.fn(),
    findAllByEmail: jest.fn((email: string) =>
      Promise.resolve(accounts.filter((a) => a.email === email)),
    ),
    findByUsername: jest.fn((username: string) =>
      Promise.resolve(accounts.find((a) => a.username === username) ?? null),
    ),
    findById: jest.fn((id: string) =>
      Promise.resolve(accounts.find((a) => a.id === id) ?? null),
    ),
    updatePassword: jest.fn((_id: string, _hash: string) => Promise.resolve()),
  };
  const store = new PasswordResetTokenStoreRedis(memoryCache());
  const sent: { to: string; token: string; username: string | null }[] = [];
  const notifier: IPasswordResetNotifier = {
    send: jest.fn((n) => {
      sent.push(n);
      return Promise.resolve();
    }),
  };
  const hasher: IPasswordHasher = {
    hash: jest.fn((p: string) => Promise.resolve(`hashed:${p}`)),
  };
  return {
    repo,
    sent,
    notifier,
    request: new RequestPasswordResetUseCase(repo, store, notifier),
    reset: new ResetPasswordUseCase(repo, store, hasher),
  };
}

describe('Recuperar contraseña', () => {
  it('por usuario: envía el enlace al correo registrado de la cuenta', async () => {
    const { request, sent } = setup([account()]);
    await request.execute('jperez');
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('jperez@workuse.com');
    expect(sent[0].username).toBe('jperez');
    expect(sent[0].token.length).toBeGreaterThanOrEqual(40);
  });

  it('por correo: también encuentra la cuenta', async () => {
    const { request, sent } = setup([account()]);
    await request.execute('  jperez@workuse.com ');
    expect(sent).toHaveLength(1);
  });

  it('no envía nada a participantes, cuentas inactivas, sin correo o inexistentes', async () => {
    const { request, sent } = setup([
      account({
        id: 'p',
        username: 'part',
        role: { id: 'r', name: 'P', code: 'PARTICIPANTE' },
      }),
      account({ id: 'i', username: 'inact', status: 'INACTIVO' }),
      account({ id: 'n', username: 'noemail', email: null }),
    ]);
    for (const id of ['part', 'inact', 'noemail', 'nadie', ''])
      await request.execute(id);
    expect(sent).toHaveLength(0);
  });

  it('enfriamiento: una segunda solicitud inmediata no reenvía el correo', async () => {
    const { request, sent } = setup([account()]);
    await request.execute('jperez');
    await request.execute('jperez');
    expect(sent).toHaveLength(1);
  });

  it('un error al enviar el correo no se propaga (no revela si la cuenta existe)', async () => {
    const { request, notifier } = setup([account()]);
    (notifier.send as jest.Mock).mockRejectedValueOnce(
      new Error('Resend caído'),
    );
    await expect(request.execute('jperez')).resolves.toBeUndefined();
  });

  it('el token cambia la contraseña una sola vez', async () => {
    const { request, reset, sent, repo } = setup([account()]);
    await request.execute('jperez');
    const { token } = sent[0];

    await reset.execute(token, 'NuevaClave2026');
    expect(repo.updatePassword).toHaveBeenCalledWith(
      'u-staff',
      'hashed:NuevaClave2026',
    );

    await expect(reset.execute(token, 'OtraClave2026')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.updatePassword).toHaveBeenCalledTimes(1);
  });

  it('rechaza tokens inventados', async () => {
    const { reset, repo } = setup([account()]);
    await expect(
      reset.execute('no-existe', 'NuevaClave2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.updatePassword).not.toHaveBeenCalled();
  });

  it('rechaza el token si la cuenta se desactivó después de pedir el enlace', async () => {
    const acc = account();
    const { request, reset, sent, repo } = setup([acc]);
    await request.execute('jperez');
    acc.status = 'INACTIVO';
    await expect(
      reset.execute(sent[0].token, 'NuevaClave2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.updatePassword).not.toHaveBeenCalled();
  });
});

import type { AuthCredentials } from './auth-credentials';

export interface IAuthRepository {
  findByEmail(email: string): Promise<AuthCredentials | null>;
  findAllByEmail(email: string): Promise<AuthCredentials[]>;
  findByUsername(username: string): Promise<AuthCredentials | null>;
  findById(id: string): Promise<AuthCredentials | null>;
  updatePassword(id: string, passwordHash: string): Promise<void>;
}

export const AUTH_REPOSITORY = Symbol('AUTH_REPOSITORY');

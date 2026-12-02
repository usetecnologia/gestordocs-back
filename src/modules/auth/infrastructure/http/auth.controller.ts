import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { Public } from '@common/decorators/public.decorator';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { RefreshTokenUseCase } from '../../application/use-cases/refresh-token.use-case';
import { AutoLoginUseCase } from '../../application/use-cases/autologin.use-case';
import { IntranetLoginUseCase } from '../../application/use-cases/intranet-login.use-case';
import { RequestPasswordResetUseCase } from '../../application/use-cases/request-password-reset.use-case';
import { ResetPasswordUseCase } from '../../application/use-cases/reset-password.use-case';
import { RequestPasswordResetDto, ResetPasswordDto } from './dtos/password-reset.dto';
import { LoginDto } from './dtos/login.dto';
import { RefreshTokenDto } from './dtos/refresh-token.dto';
import { AutoLoginDto } from './dtos/autologin.dto';
import { IntranetLoginDto } from './dtos/intranet-login.dto';
import { LoginResponseDto, TokensResponseDto } from './dtos/auth-response.dto';

const RECOVERY_REQUESTED_MESSAGE =
  'Si la cuenta existe y está habilitada, enviamos un enlace al correo registrado.';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly autoLoginUseCase: AutoLoginUseCase,
    private readonly intranetLoginUseCase: IntranetLoginUseCase,
    private readonly requestPasswordResetUseCase: RequestPasswordResetUseCase,
    private readonly resetPasswordUseCase: ResetPasswordUseCase,
  ) {}

  @Post('recovery-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Pedir el enlace para restablecer la contraseña (solo staff)',
    description:
      'Acepta usuario o correo. Si la cuenta existe, es de staff y está activa, envía el enlace al ' +
      'correo registrado en la cuenta. Responde siempre lo mismo para no revelar qué cuentas existen.',
  })
  @ApiOkResponse({ schema: { example: { message: RECOVERY_REQUESTED_MESSAGE } } })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto): Promise<{ message: string }> {
    await this.requestPasswordResetUseCase.execute(dto.identifier);
    return { message: RECOVERY_REQUESTED_MESSAGE };
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restablecer la contraseña con el token del correo' })
  @ApiOkResponse({ schema: { example: { message: 'Tu contraseña se actualizó correctamente.' } } })
  @ApiBadRequestResponse({ description: 'Token inválido o vencido, o contraseña no válida.' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ message: string }> {
    await this.resetPasswordUseCase.execute(dto.token, dto.password);
    return { message: 'Tu contraseña se actualizó correctamente.' };
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Iniciar sesión' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Credenciales inválidas o cuenta inactiva.' })
  login(@Body() dto: LoginDto): Promise<LoginResponseDto> {
    return this.loginUseCase.execute(dto) as Promise<LoginResponseDto>;
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar tokens de sesión' })
  @ApiOkResponse({ type: TokensResponseDto })
  @ApiUnauthorizedResponse({ description: 'Refresh token inválido o expirado.' })
  refresh(@Body() dto: RefreshTokenDto): Promise<TokensResponseDto> {
    return this.refreshTokenUseCase.execute(dto) as Promise<TokensResponseDto>;
  }

  @Post('autologin')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Autologin por DNI vía Workuse — crea o actualiza el usuario',
    description:
      'Si Workuse reporta al participante como retirado, se le finaliza automáticamente el proceso ' +
      'abierto y se corta el ingreso con 403. Se usa 403 y no 401 a propósito: la identidad se ' +
      'resolvió bien, lo que falta es permiso — y el frontend distingue ese caso para mostrar el ' +
      'mensaje de retiro en vez de los pasos de reintento.',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiForbiddenResponse({ description: 'El participante está retirado del programa.' })
  @ApiNotFoundResponse({ description: 'DNI no encontrado en Workuse o país no configurado.' })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
  @ApiServiceUnavailableResponse({ description: 'No se pudo conectar con el servicio externo.' })
  autoLogin(@Body() dto: AutoLoginDto): Promise<LoginResponseDto> {
    return this.autoLoginUseCase.execute(dto.dni) as Promise<LoginResponseDto>;
  }

  @Post('intranet')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Autologin por email vía intranet — no crea usuarios' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'Email inválido.' })
  @ApiForbiddenResponse({ description: 'El email no fue validado por la intranet.' })
  @ApiUnauthorizedResponse({ description: 'El usuario no existe o está inactivo en la plataforma.' })
  intranetLogin(@Body() dto: IntranetLoginDto): Promise<LoginResponseDto> {
    return this.intranetLoginUseCase.execute(dto) as Promise<LoginResponseDto>;
  }
}

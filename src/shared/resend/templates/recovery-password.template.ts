const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function recoveryPasswordTemplate(params: {
  name: string;
  username: string | null;
  token: string;
  frontendUrl: string;
  expiresInMinutes: number;
}): string {
  const { token, frontendUrl, expiresInMinutes } = params;
  const name = escapeHtml(params.name);
  const resetUrl = `${frontendUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  const usernameLine = params.username
    ? `<p style="margin: 0 0 16px;">Tu usuario es <strong>${escapeHtml(params.username)}</strong>.</p>`
    : '';

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Restablecer contraseña</title>
</head>
<body style="font-family: Arial, sans-serif; background: #eef1f9; padding: 24px; color: #1f2937;">
  <div style="max-width: 560px; margin: auto; background: #fff; border-radius: 12px; padding: 32px;">
    <h2 style="margin: 0 0 16px; color: #13286d;">Restablecer contraseña</h2>
    <p style="margin: 0 0 16px;">Hola <strong>${name}</strong>,</p>
    <p style="margin: 0 0 16px;">Recibimos una solicitud para restablecer la contraseña de tu cuenta en el sistema de documentos de USE.</p>
    ${usernameLine}
    <div style="text-align: center; margin: 32px 0;">
      <a href="${resetUrl}"
         style="background: #2A4FC5; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-size: 15px;">
        Crear una nueva contraseña
      </a>
    </div>
    <p style="color: #6b7280; font-size: 14px;">El enlace vence en ${expiresInMinutes} minutos y solo se puede usar una vez. Si no pediste este cambio, ignora este correo: tu contraseña actual sigue funcionando.</p>
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
    <p style="color: #9ca3af; font-size: 12px; word-break: break-all;">Si el botón no funciona, copia y pega este enlace en tu navegador:<br />${resetUrl}</p>
  </div>
</body>
</html>
  `.trim();
}

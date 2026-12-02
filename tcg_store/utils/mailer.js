const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD
    }
});

async function enviarCorreoVerificacion(email, nombre, token) {
    const baseUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const enlace = `${baseUrl}/api/auth/verificar?token=${token}`;

    console.log(`\n🔗 Enlace de verificación para ${email}:\n${enlace}\n`);

    await transporter.sendMail({
        from: `"PokéStore TCG" <${process.env.GMAIL_USER}>`,
        to: email,
        subject: 'Verifica tu cuenta en PokéStore TCG ⚡',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
                <h2 style="color: #1e293b;">¡Hola, ${nombre}!</h2>
                <p>Gracias por registrarte en <strong>PokéStore TCG</strong>. Haz clic en el botón para activar tu cuenta:</p>
                <p style="text-align: center; margin: 28px 0;">
                    <a href="${enlace}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                        Verificar mi correo
                    </a>
                </p>
                <p style="font-size: 12px; color: #64748b;">Si el botón no funciona, copia y pega este enlace: ${enlace}</p>
            </div>
        `
    });
}

async function enviarCorreoRecuperacion(email, nombre, token) {
    const baseUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const enlace = `${baseUrl}/?resetToken=${token}`;

    console.log(`\n🔑 Enlace de recuperación para ${email}:\n${enlace}\n`);

    await transporter.sendMail({
        from: `"PokéStore TCG" <${process.env.GMAIL_USER}>`,
        to: email,
        subject: 'Recupera tu contraseña en PokéStore TCG 🔑',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
                <h2 style="color: #1e293b;">Hola, ${nombre}</h2>
                <p>Recibimos una solicitud para restablecer tu contraseña en <strong>PokéStore TCG</strong>. Este enlace expira en 1 hora:</p>
                <p style="text-align: center; margin: 28px 0;">
                    <a href="${enlace}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                        Restablecer contraseña
                    </a>
                </p>
                <p style="font-size: 12px; color: #64748b;">Si no solicitaste este cambio, ignora este correo.</p>
            </div>
        `
    });
}

module.exports = { enviarCorreoVerificacion, enviarCorreoRecuperacion };
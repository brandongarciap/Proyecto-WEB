const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Usuario = require('../models/Usuario');
const { enviarCorreoVerificacion, enviarCorreoRecuperacion } = require('../utils/mailer');
const {
    COOKIE_NAME,
    SESSION_DURATION,
    crearSesion,
    validarSesion,
    autenticarUsuario
} = require('../middleware/auth');

function hashearPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

function verificarPassword(password, almacenado) {
    const [salt, hashOriginal] = (almacenado || '').split(':');
    if (!salt || !hashOriginal) return false;
    const hashPrueba = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hashOriginal, 'hex'), Buffer.from(hashPrueba, 'hex'));
}

function setCookieSesion(res, token) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION / 1000}${secure}`);
}

// 1. Registro de cuenta nueva
router.post('/registro', async (req, res) => {
    try {
        const { nombre, email, password } = req.body || {};
        if (!nombre || !email || !password || password.length < 6) {
            return res.status(400).json({ mensaje: 'Completa todos los campos (contraseña mínimo 6 caracteres).' });
        }

        const existe = await Usuario.findOne({ email: email.toLowerCase().trim() });
        if (existe) {
            return res.status(409).json({ mensaje: 'Ese correo ya está registrado.' });
        }

        const tokenVerificacion = crypto.randomBytes(32).toString('hex');
        const nuevoUsuario = await Usuario.create({
            nombre: nombre.trim(),
            email: email.toLowerCase().trim(),
            passwordHash: hashearPassword(password),
            rol: 'cliente',
            verificado: false,
            tokenVerificacion,
            expiracionToken: new Date(Date.now() + 24 * 60 * 60 * 1000)
        });

        await enviarCorreoVerificacion(nuevoUsuario.email, nuevoUsuario.nombre, tokenVerificacion);

        res.status(201).json({
            mensaje: 'Cuenta creada. Revisa tu bandeja de entrada para verificar tu correo.'
        });
    } catch (error) {
        res.status(500).json({ mensaje: 'Error al registrar usuario', error: error.message });
    }
});

// 2. Verificación desde el enlace del correo
router.get('/verificar', async (req, res) => {
    try {
        const { token } = req.query;
        if (!token) return res.status(400).send('Token inválido.');

        const usuario = await Usuario.findOne({
            tokenVerificacion: token,
            expiracionToken: { $gt: new Date() }
        });

        if (!usuario) {
            return res.status(400).send('<h2>El enlace de verificación expiró o no es válido.</h2>');
        }

        usuario.verificado = true;
        usuario.tokenVerificacion = null;
        usuario.expiracionToken = null;
        await usuario.save();

        res.redirect('/?verificado=1');
    } catch (error) {
        res.status(500).send('Error al verificar la cuenta.');
    }
});

// 3. Inicio de sesión
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const usuario = await Usuario.findOne({ email: String(email || '').toLowerCase().trim() });

        if (!usuario || !verificarPassword(String(password || ''), usuario.passwordHash)) {
            return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos.' });
        }

        if (!usuario.verificado) {
            return res.status(403).json({ mensaje: 'Debes verificar tu correo electrónico antes de iniciar sesión.' });
        }

        const token = crearSesion({
            id: usuario._id.toString(),
            nombre: usuario.nombre,
            email: usuario.email,
            rol: usuario.rol
        });

        setCookieSesion(res, token);
        res.json({
            mensaje: 'Sesión iniciada',
            usuario: { nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }
        });
    } catch (error) {
        res.status(500).json({ mensaje: 'Error al iniciar sesión', error: error.message });
    }
});

// 4. Consultar sesión actual
router.get('/me', (req, res) => {
    const cookie = (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${COOKIE_NAME}=`));
    const token = cookie ? decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1)) : null;
    const sesion = validarSesion(token);
    if (!sesion) return res.status(401).json({ autenticado: false });
    res.json({ autenticado: true, usuario: sesion });
});

// 5. Cambiar contraseña (usuario autenticado)
router.put('/cambiar-password', autenticarUsuario, async (req, res) => {
    try {
        const { passwordActual, passwordNueva } = req.body || {};
        if (!passwordActual || !passwordNueva || passwordNueva.length < 6) {
            return res.status(400).json({ mensaje: 'La nueva contraseña debe tener al menos 6 caracteres.' });
        }

        const usuario = await Usuario.findById(req.usuario.id);
        if (!usuario || !verificarPassword(passwordActual, usuario.passwordHash)) {
            return res.status(401).json({ mensaje: 'La contraseña actual es incorrecta.' });
        }

        usuario.passwordHash = hashearPassword(passwordNueva);
        await usuario.save();

        res.json({ mensaje: 'Contraseña actualizada correctamente.' });
    } catch (error) {
        res.status(500).json({ mensaje: 'Error al cambiar la contraseña', error: error.message });
    }
});

// 6. Solicitar recuperación de contraseña olvidada
router.post('/olvide-password', async (req, res) => {
    try {
        const { email } = req.body || {};
        if (!email) return res.status(400).json({ mensaje: 'Ingresa tu correo electrónico.' });

        const usuario = await Usuario.findOne({ email: String(email).toLowerCase().trim() });
        if (!usuario) {
            return res.json({ mensaje: 'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.' });
        }

        const tokenRecuperacion = crypto.randomBytes(32).toString('hex');
        usuario.tokenVerificacion = tokenRecuperacion;
        usuario.expiracionToken = new Date(Date.now() + 60 * 60 * 1000);
        await usuario.save();

        await enviarCorreoRecuperacion(usuario.email, usuario.nombre, tokenRecuperacion);

        res.json({ mensaje: 'Te enviamos un enlace a tu correo para restablecer tu contraseña.' });
    } catch (error) {
        res.status(500).json({ mensaje: 'Error al solicitar recuperación', error: error.message });
    }
});

// 7. Restablecer contraseña con el token recibido del correo (NO inicia sesión automática)
router.post('/restablecer-password', async (req, res) => {
    try {
        const { token, passwordNueva } = req.body || {};
        if (!token || !passwordNueva || passwordNueva.length < 6) {
            return res.status(400).json({ mensaje: 'El enlace es inválido o la contraseña tiene menos de 6 caracteres.' });
        }

        const usuario = await Usuario.findOne({
            tokenVerificacion: token,
            expiracionToken: { $gt: new Date() }
        });

        if (!usuario) {
            return res.status(400).json({ mensaje: 'El enlace de recuperación expiró o no es válido.' });
        }

        usuario.passwordHash = hashearPassword(passwordNueva);
        usuario.tokenVerificacion = null;
        usuario.expiracionToken = null;
        usuario.verificado = true;
        await usuario.save();

        res.json({ mensaje: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión con tu nueva contraseña.' });
    } catch (error) {
        res.status(500).json({ mensaje: 'Error al restablecer la contraseña', error: error.message });
    }
});

// 8. Cerrar sesión
router.post('/logout', (req, res) => {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
    res.json({ mensaje: 'Sesión cerrada' });
});

module.exports = router;
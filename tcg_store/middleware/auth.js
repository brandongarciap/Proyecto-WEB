const crypto = require('crypto');

const COOKIE_NAME = 'pokestore_sesion';
const SESSION_DURATION = 8 * 60 * 60 * 1000;

function firma(valor) {
    return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(valor).digest('hex');
}

function crearSesion(datosUsuario) {
    const payload = Buffer.from(JSON.stringify({
        id: datosUsuario.id,
        nombre: datosUsuario.nombre,
        email: datosUsuario.email,
        rol: datosUsuario.rol,
        exp: Date.now() + SESSION_DURATION
    })).toString('base64url');
    return `${payload}.${firma(payload)}`;
}

function validarSesion(token) {
    if (!token || !process.env.SESSION_SECRET) return null;
    const partes = token.split('.');
    if (partes.length !== 2) return null;
    const [payload, firmaRecibida] = partes;
    const recibida = Buffer.from(firmaRecibida);
    const esperada = Buffer.from(firma(payload));
    if (recibida.length !== esperada.length || !crypto.timingSafeEqual(recibida, esperada)) return null;
    try {
        const datos = JSON.parse(Buffer.from(payload, 'base64url').toString());
        return datos.id && datos.exp > Date.now() ? datos : null;
    } catch {
        return null;
    }
}

function obtenerToken(req) {
    const cookie = (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${COOKIE_NAME}=`));
    return cookie ? decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1)) : null;
}

function autenticarUsuario(req, res, next) {
    const sesion = validarSesion(obtenerToken(req));
    if (!sesion) return res.status(401).json({ mensaje: 'Debes iniciar sesión' });
    req.usuario = sesion;
    next();
}

function soloAdmin(req, res, next) {
    if (!req.usuario || req.usuario.rol !== 'admin') {
        return res.status(403).json({ mensaje: 'Acceso exclusivo para administradores' });
    }
    next();
}

module.exports = {
    COOKIE_NAME,
    SESSION_DURATION,
    crearSesion,
    validarSesion,
    autenticarUsuario,
    soloAdmin
};
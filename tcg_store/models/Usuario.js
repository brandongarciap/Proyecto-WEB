const mongoose = require('mongoose');

const usuarioSchema = new mongoose.Schema({
    nombre: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    rol: { type: String, enum: ['cliente', 'admin'], default: 'cliente' },
    verificado: { type: Boolean, default: false },
    tokenVerificacion: { type: String, default: null },
    expiracionToken: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Usuario', usuarioSchema);
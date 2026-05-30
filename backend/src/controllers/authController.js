const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess, sendError } = require('../utils/response');

// Simple in-memory users store (replace with SQL Server implementation when configured)
const users = [];

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be defined in production environment');
}
const TOKEN_EXPIRES = '7d';
const FALLBACK_SECRET = 'dev_key_only_for_development';
const BCRYPT_ROUNDS = 10;

exports.register = async (request, reply) => {
  try {
    const { email, password, name } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);
    const exists = users.find(u => u.email === email);
    if (exists) return sendError(reply, 'Usuario ya existe', 409);
    const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = { id: uuidv4(), email, name: name || email, password: hashed };
    users.push(user);
    const secret = JWT_SECRET || FALLBACK_SECRET;
    const token = jwt.sign({ sub: user.id, email: user.email }, secret, { expiresIn: TOKEN_EXPIRES });
    sendSuccess(reply, { token, user: { id: user.id, email: user.email, name: user.name } }, 201);
  } catch (err) {
    console.error('Register error:', err);
    sendError(reply, 'Error al registrar', 500);
  }
};

exports.login = async (request, reply) => {
  try {
    const { email, password } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);
    const user = users.find(u => u.email === email);
    if (!user) return sendError(reply, 'Credenciales inválidas', 401);
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return sendError(reply, 'Credenciales inválidas', 401);
    const secret = JWT_SECRET || FALLBACK_SECRET;
    const token = jwt.sign({ sub: user.id, email: user.email }, secret, { expiresIn: TOKEN_EXPIRES });
    sendSuccess(reply, { token, user: { id: user.id, email: user.email, name: user.name } }, 200);
  } catch (err) {
    console.error('Login error:', err);
    sendError(reply, 'Error al autenticar', 500);
  }
};

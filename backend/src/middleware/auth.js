import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, ah } from '../utils/AppError.js';

export const signToken = (id) => jwt.sign({ id }, env.jwtSecret, { expiresIn: env.jwtExpires });

export const protect = ah(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Please log in to continue.');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired. Please log in again.');
  }
  const user = await User.findById(payload.id);
  if (!user) throw new AppError(401, 'INVALID_TOKEN', 'Account no longer exists.');
  req.user = user;
  next();
});

export const requireRole = (role) => (req, _res, next) =>
  req.user.role === role
    ? next()
    : next(new AppError(403, 'FORBIDDEN', `Only ${role === 'manager' ? 'project managers' : 'team members'} can do this.`));

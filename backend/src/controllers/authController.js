import { User } from '../models/User.js';
import { AppError, ah } from '../utils/AppError.js';
import { signToken } from '../middleware/auth.js';

export const register = ah(async (req, res) => {
  const exists = await User.findOne({ email: req.body.email });
  if (exists) throw new AppError(409, 'DUPLICATE', 'That email is already registered.', { email: 'An account with this email already exists.' });
  const user = await User.create(req.body);
  res.status(201).json({ token: signToken(user._id), user });
});

export const login = ah(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  if (!user || !(await user.matchPassword(req.body.password))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  res.json({ token: signToken(user._id), user });
});

export const me = (req, res) => res.json({ user: req.user });

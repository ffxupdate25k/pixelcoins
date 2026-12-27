const { BOT_TOKEN, ADMIN_IDS } = require('./srv-config');
const { verifyInitData } = require('./srv-initdata');
const svc = require('./srv-services');
const { HttpError, wrap } = require('./srv-errors');
const requireAuth = wrap(async (req, res, next) => {
  const h = req.headers.authorization || '';
  const data = h.startsWith('tma ') && verifyInitData(h.slice(4), BOT_TOKEN);
  if (!data || !data.user) throw new HttpError(401, 'Open this app from Telegram.');
  const m = /^ref_(\d{1,15})$/.exec(data.start_param);
  req.user = await svc.registerUser(data.user, m ? Number(m[1]) : null);
  req.isAdmin = ADMIN_IDS.includes(req.user.id);
  if (req.user.banned && !req.isAdmin) throw new HttpError(403, 'Your account is blocked.');
  next();
});
const requireGate = wrap(async (req, res, next) => {
  if (!req.isAdmin && !(await svc.checkGate(req.user.id)).passed) throw new HttpError(403, 'Join the channels first.', { gate: true });
  next();
});
const requireAdmin = (req, res, next) => next(req.isAdmin ? undefined : new HttpError(403, 'Admins only.'));
module.exports = { requireAuth, requireGate, requireAdmin };

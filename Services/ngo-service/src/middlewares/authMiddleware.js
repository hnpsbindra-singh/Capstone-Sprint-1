const jwt = require('jsonwebtoken');
const config = require('../config/env');

function authMiddleware(req, res, next) {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
  }

  const token = header.split(' ')[1];
  try {
    const decoded = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });

    if (decoded.role === 'NGO' && decoded.isApproved === false) {
      return res.status(403).json({ error: 'Your NGO account is pending administrator approval.' });
    }

    req.user = {
      username: decoded.sub,
      role: decoded.role,
      userId: decoded.userId,
      isApproved: decoded.isApproved !== false,
      mobileNumber: decoded.mobileNumber || '',
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    next();
  };
}

module.exports = { authMiddleware, requireRole };

const basicAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please provide Basic Auth credentials.',
      hint: 'Authorization: Basic base64(username:password)',
    });
  }

  try {
    const base64Credentials = authHeader.split(' ')[1];
    const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
    const [username, password] = credentials.split(':');

    const validUsername = process.env.ADMIN_USERNAME || 'admin';
    const validPassword = process.env.ADMIN_PASSWORD || 'admin123';

    if (username === validUsername && password === validPassword) {
      req.admin = { username };
      return next();
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid credentials. Access denied.',
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: 'Malformed authorization header.',
    });
  }
};

module.exports = basicAuth;

let appInstance = null;

module.exports = (req, res) => {
  try {
    if (!appInstance) {
      appInstance = require('../server');
    }
    return appInstance(req, res);
  } catch (err) {
    console.error('[Vercel Serverless Startup Error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify({
        error: 'Backend startup failed',
        details: err.message,
        code: err.code || null,
        nodeVersion: process.version,
      })
    );
  }
};

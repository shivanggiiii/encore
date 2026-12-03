// Express 4 does not catch errors from async route handlers. Wrap every async route with this
// so an unexpected error becomes a clean "500 Internal server error" instead of a hung request.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Responses that carry secrets (QR tokens) must never be cached by browsers or proxies.
const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  next();
};

export default noStore;

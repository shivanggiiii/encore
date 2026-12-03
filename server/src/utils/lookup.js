const { User } = require('../models');

// Looks up user names for a list of user IDs in ONE query. Returns a Map(user_id -> name).
// (This replaces the SQL JOIN on the users table.)
async function nameMap(ids) {
  const unique = [...new Set(ids.filter((v) => v !== null && v !== undefined))];
  if (unique.length === 0) return new Map();
  const users = await User.find({ user_id: { $in: unique } }).select('user_id name -_id').lean();
  return new Map(users.map((u) => [u.user_id, u.name]));
}

// Escapes text so it can be used inside a case-insensitive MongoDB regex search safely
function escapeRegex(v) {
  return String(v).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Listing ID from a URL. Returns null if it is not a whole number (the route then answers "not found")
function parseId(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { nameMap, escapeRegex, parseId };

const bcrypt = require('bcryptjs');
const { User, createWithId } = require('../models');

// Creates the default admin on first run (does nothing if that email already exists)
async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@encore.app').trim().toLowerCase();
  if (await User.exists({ email })) return;
  await createWithId(User, 'users', 'user_id', {
    name: process.env.ADMIN_NAME || 'System Admin',
    email,
    phone: '0000000000',
    address: 'N/A',
    password_hash: bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'Admin@123', 10),
    user_type: 'admin',
  });
  console.log(`Default admin created: ${email}`);
}

module.exports = { seedAdmin };

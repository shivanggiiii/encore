// MongoDB connection (Mongoose). Works with a local MongoDB or MongoDB Atlas.
const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('\nMONGODB_URI is missing. Copy server/.env.example to server/.env and set MONGODB_URI');
    console.error('(local: mongodb://127.0.0.1:27017/encore, or your MongoDB Atlas connection string).\n');
    process.exit(1);
  }
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || undefined, // optional: overrides the database name in the URI
      serverSelectionTimeoutMS: 10000,
    });
  } catch (err) {
    console.error(`\nCould not connect to MongoDB: ${err.message}`);
    console.error('Check MONGODB_URI, that MongoDB is running, and (Atlas) your IP access list and password.\n');
    process.exit(1);
  }
  // Make sure all indexes exist (unique email, one active listing per ticket, ...) before serving requests
  const models = require('../models');
  await Promise.all(Object.values(models.all).map((m) => m.init()));
  return mongoose.connection;
}

module.exports = { connectDB };

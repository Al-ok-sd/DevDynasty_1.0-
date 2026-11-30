import mongoose from 'mongoose';
import env from './env.js';

// Turns driver errors into a short hint. The connection string is never printed (it contains credentials).
const explain = (error) => {
  const message = String(error?.message ?? error);
  if (/ECONNREFUSED/.test(message)) return 'cannot reach MongoDB. Is it running, and are the host and port correct?';
  if (/Authentication failed|bad auth/i.test(message)) return 'wrong database username or password.';
  if (/ENOTFOUND|querySrv/i.test(message)) return 'host name not found. Check the cluster address and your internet connection.';
  if (/whitelist|not authorized|IP that isn't/i.test(message)) return 'access denied. For Atlas, add your IP under Network Access.';
  if (/Server selection timed out/i.test(message)) return 'server selection timed out. Check the address, network access and that MongoDB is running.';
  return message;
};

const connectDB = async () => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not defined. Check your .env file.');
  }

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
  });

  try {
    const conn = await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 10000 });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    throw new Error(`MongoDB connection failed: ${explain(error)}`);
  }
};

export default connectDB;

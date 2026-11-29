import mongoose from "mongoose";

let cached = global.mongoose || { conn: null, promise: null };

if (!global.mongoose) {
  global.mongoose = cached;
}

// Mongoose readyState: 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
const READYSTATE_CONNECTED = 1;
const READYSTATE_CONNECTING = 2;

export const connectDB = async () => {
  // If the live connection is already open, reuse it — checking readyState
  // rather than cached.conn is essential on serverless (Vercel) where the
  // cached mongoose object can survive a cold start but the underlying TCP
  // connection was dropped, leaving readyState at 0.
  if (mongoose.connection.readyState === READYSTATE_CONNECTED) {
    return mongoose.connection;
  }

  if (!process.env.MONGODB_URI) {
    const msg = "DB ERROR: MONGODB_URI environment variable is NOT SET. Please add it in Vercel Environment Variables.";
    console.error(msg);
    throw new Error(msg);
  }

  // If a connection attempt is already in flight (readyState === 2 or we have
  // a pending promise), await it instead of opening a parallel connection.
  if (
    mongoose.connection.readyState === READYSTATE_CONNECTING ||
    cached.promise
  ) {
    if (!cached.promise) {
      cached.promise = mongoose.connection.asPromise();
    }
    cached.conn = await cached.promise;
    return cached.conn;
  }

  const opts = {
    bufferCommands: false,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  };

  console.log("DB: Connecting to MongoDB...");
  console.log("DB: URI starts with:", process.env.MONGODB_URI.substring(0, 20) + "...");

  cached.promise = mongoose
    .connect(process.env.MONGODB_URI, opts)
    .then((mongooseInstance) => {
      console.log("DB: MongoDB CONNECTED successfully");
      return mongooseInstance;
    })
    .catch((err) => {
      console.error("DB: Connection FAILED - Full error:");
      console.error("  Name:", err.name);
      console.error("  Message:", err.message);
      if (err.reason) {
        console.error("  Reason:", err.reason);
      }
      cached.promise = null;
      throw err;
    });

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }

  return cached.conn;
};

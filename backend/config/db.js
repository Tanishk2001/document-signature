// Day 1: Server & DB setup
const mongoose = require("mongoose");

async function connectDB() {
  try {
    const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/doc-signature";
    await mongoose.connect(uri);
    console.log("✅ MongoDB connected:", mongoose.connection.host);
    await dropStaleIndexes();
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  }
}

// Cleans up indexes left behind by fields that no longer exist on the
// current schema (e.g. Document.signToken, retired when the multi-signer
// refactor moved tokens onto Signer instead). Mongoose never drops indexes
// on its own, so a unique index on a since-removed field can silently
// block every insert after the first with E11000 duplicate key errors on
// `null`. Safe to run on every startup — dropIndex on a missing index is a
// no-op we just swallow.
async function dropStaleIndexes() {
  const legacy = [{ collection: "documents", index: "signToken_1" }];
  for (const { collection, index } of legacy) {
    try {
      await mongoose.connection.db.collection(collection).dropIndex(index);
      console.log(`🧹 Dropped stale index ${index} on ${collection}`);
    } catch (err) {
      // IndexNotFound (code 27) just means it's already clean — fine.
      if (err.codeName !== "IndexNotFound") {
        console.warn(`Could not drop stale index ${index} on ${collection}:`, err.message);
      }
    }
  }
}

module.exports = connectDB;

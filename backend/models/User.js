// Day 2: Auth System (JWT) - User model
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true }, // stored as bcrypt hash
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);

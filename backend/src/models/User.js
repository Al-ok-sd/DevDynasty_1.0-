import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const USER_ROLES = Object.freeze(['student', 'teacher', 'club_moderator', 'admin']);

const SALT_ROUNDS = 12;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },

    // Optional for non-students. Empty values are stored as "missing" so the
    // unique index below only applies when a student ID actually exists.
    studentId: {
      type: String,
      trim: true,
      uppercase: true,
      set: (value) =>
        value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value,
      match: [/^[A-Z0-9-]{4,20}$/, 'Student ID may contain letters, numbers and hyphens (4-20 characters)'],
      required: [
        function studentIdRequired() {
          return this.role === 'student';
        },
        'Student ID is required for students',
      ],
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email is too long'],
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },

    // Hidden from queries by default. Use .select('+password') when verifying a login.
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      maxlength: [72, 'Password cannot exceed 72 characters'], // bcrypt's input limit
      validate: {
        validator: (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
        message: 'Password must contain at least one letter and one number',
      },
      select: false,
    },

    role: {
      type: String,
      enum: { values: USER_ROLES, message: '{VALUE} is not a valid role' },
      default: 'student',
    },

    isEmailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    // Tokens issued before this moment are rejected (set when the password changes).
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

// ---- Indexes ----
// email: unique index is created by `unique: true` above.
userSchema.index(
  { studentId: 1 },
  { unique: true, partialFilterExpression: { studentId: { $type: 'string' } } }
);
userSchema.index({ role: 1, isActive: 1 });

// ---- Password hashing ----
// Field validation runs before this hook, so rules apply to the plain-text value.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
  if (!this.isNew) {
    this.passwordChangedAt = new Date(Date.now() - 1000);
  }
});

// Query-style updates bypass the hook above, so block them from touching passwords.
userSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function blockPlainPasswordUpdate() {
  const update = this.getUpdate() || {};
  const touchesPassword =
    'password' in update ||
    Object.values(update).some((op) => op && typeof op === 'object' && 'password' in op);
  if (touchesPassword) {
    throw new Error('Passwords must be changed through document.save() so they are hashed.');
  }
});

// ---- Instance methods ----
userSchema.methods.comparePassword = async function comparePassword(candidate) {
  if (!this.password) {
    throw new Error('Password not loaded. Query the user with .select("+password").');
  }
  return bcrypt.compare(candidate, this.password);
};

// Never leak the hash or internals in JSON responses.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.passwordChangedAt;
    delete ret.__v;
    return ret;
  },
});

const User = mongoose.model('User', userSchema);

export default User;

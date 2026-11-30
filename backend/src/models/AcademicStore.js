import mongoose from 'mongoose';

const academicStoreSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'main' },
    revision: { type: Number, required: true, default: 0 },
    store: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: () => ({ version: 1, semesters: [], schedules: [], occurrences: [] }),
    },
  },
  { timestamps: true }
);

const AcademicStore = mongoose.model('AcademicStore', academicStoreSchema);

export default AcademicStore;

import mongoose from "mongoose";

const quarantineSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true,
  },
  testId: {
    type: String,
    required: true,
  },
  suite: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  owner: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 80,
  },
  reason: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 300,
  },
  createdAt: {
    type: Date,
    required: true,
    default: () => new Date(),
  },
  releasedAt: {
    type: Date,
    default: null,
  },
});

quarantineSchema.index(
  { projectId: 1, testId: 1 },
  { unique: true, partialFilterExpression: { releasedAt: null } },
);
quarantineSchema.index({ projectId: 1, createdAt: -1 });

export const QuarantineModel = mongoose.model("Quarantine", quarantineSchema);

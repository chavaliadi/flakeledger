import mongoose from "mongoose";

const totalsSchema = new mongoose.Schema(
  {
    total: { type: Number, required: true },
    passed: { type: Number, required: true },
    failed: { type: Number, required: true },
    skipped: { type: Number, required: true },
  },
  { _id: false },
);

const runSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true,
  },
  externalId: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 200,
  },
  commitSha: {
    type: String,
    required: true,
  },
  environment: {
    type: String,
    required: true,
  },
  ranAt: {
    type: Date,
    required: true,
  },
  totals: {
    type: totalsSchema,
    required: true,
  },
});

runSchema.index({ projectId: 1, externalId: 1 }, { unique: true });
runSchema.index({ projectId: 1, ranAt: -1 });

export const RunModel = mongoose.model("Run", runSchema);

import mongoose from "mongoose";

const resultSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true,
  },
  runId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Run",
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
  commitSha: {
    type: String,
    required: true,
  },
  environment: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ["passed", "failed", "skipped"],
    required: true,
  },
  durationMs: {
    type: Number,
    required: true,
  },
  message: {
    type: String,
    default: null,
  },
  ranAt: {
    type: Date,
    required: true,
  },
});

resultSchema.index({ projectId: 1, testId: 1, ranAt: -1 });
resultSchema.index({ projectId: 1, ranAt: 1 });
resultSchema.index({ runId: 1 });

export const ResultModel = mongoose.model("Result", resultSchema);

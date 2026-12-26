import mongoose, { type InferSchemaType } from "mongoose";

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
    // Allow empty string for JUnit reports without classname or suite name, but reject missing values.
    required: function (this: { suite?: unknown }): boolean {
      return typeof this.suite !== "string";
    },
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

type ResultAttrs = Omit<InferSchemaType<typeof resultSchema>, "suite"> & {
  suite: string;
};

export const ResultModel = mongoose.model<ResultAttrs>("Result", resultSchema);

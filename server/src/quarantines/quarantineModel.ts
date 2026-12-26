import mongoose, { type InferSchemaType } from "mongoose";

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
    // Allow empty string for JUnit reports without classname or suite name, but reject missing values.
    required: function (this: { suite?: unknown }): boolean {
      return typeof this.suite !== "string";
    },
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

type QuarantineAttrs = Omit<
  InferSchemaType<typeof quarantineSchema>,
  "suite"
> & {
  suite: string;
};

export const QuarantineModel = mongoose.model<QuarantineAttrs>(
  "Quarantine",
  quarantineSchema,
);

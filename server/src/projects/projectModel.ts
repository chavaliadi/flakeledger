import mongoose, { type InferSchemaType } from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    apiKeyHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
  },
  { timestamps: true },
);

export type ProjectDocument = InferSchemaType<typeof projectSchema>;

export const ProjectModel = mongoose.model("Project", projectSchema);

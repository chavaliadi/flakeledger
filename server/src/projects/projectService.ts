import mongoose from "mongoose";
import { AppError } from "../http/errors.js";
import { generateApiKey, hashApiKey } from "./apiKey.js";
import { ProjectModel } from "./projectModel.js";

export interface PublicProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectWithApiKey {
  project: PublicProject;
  apiKey: string;
}

function toPublicProject(project: {
  _id: mongoose.Types.ObjectId;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}): PublicProject {
  return {
    id: project._id.toString(),
    name: project.name,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export async function getOwnedProject(
  ownerId: string,
  projectId: string,
): Promise<PublicProject> {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError(400, "INVALID_ID", "Invalid project id");
  }

  const project = await ProjectModel.findOne({ _id: projectId, ownerId });
  if (!project) {
    throw new AppError(404, "NOT_FOUND", "Project not found");
  }

  return toPublicProject(project);
}

export async function listProjectsForOwner(
  ownerId: string,
): Promise<PublicProject[]> {
  const projects = await ProjectModel.find({ ownerId }).sort({ createdAt: -1 });
  return projects.map(toPublicProject);
}

export async function createProject(
  ownerId: string,
  name: string,
): Promise<ProjectWithApiKey> {
  const apiKey = generateApiKey();
  const apiKeyHash = hashApiKey(apiKey);

  const project = await ProjectModel.create({
    ownerId,
    name,
    apiKeyHash,
  });

  return {
    project: toPublicProject(project),
    apiKey,
  };
}

export async function rotateProjectApiKey(
  ownerId: string,
  projectId: string,
): Promise<ProjectWithApiKey> {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError(400, "INVALID_ID", "Invalid project id");
  }

  const apiKey = generateApiKey();
  const apiKeyHash = hashApiKey(apiKey);

  // Filter by both _id and ownerId so another user's project yields 404 without leaking existence.
  const project = await ProjectModel.findOneAndUpdate(
    { _id: projectId, ownerId },
    { $set: { apiKeyHash } },
    { returnDocument: "after" },
  );

  if (!project) {
    throw new AppError(404, "NOT_FOUND", "Project not found");
  }

  return {
    project: toPublicProject(project),
    apiKey,
  };
}

import mongoose from "mongoose";
import { isDuplicateKeyError } from "../config/db.js";
import { AppError } from "../http/errors.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { getOwnedProject } from "../projects/projectService.js";
import { QuarantineModel } from "./quarantineModel.js";

export interface PublicQuarantine {
  id: string;
  testId: string;
  suite: string;
  name: string;
  owner: string;
  reason: string;
  createdAt: string;
  releasedAt: string | null;
}

export interface CreateQuarantineInput {
  ownerId: string;
  projectId: string;
  testId: string;
  owner: string;
  reason: string;
}

function toPublicQuarantine(doc: {
  _id: mongoose.Types.ObjectId;
  testId: string;
  suite: string;
  name: string;
  owner: string;
  reason: string;
  createdAt: Date;
  releasedAt?: Date | null;
}): PublicQuarantine {
  return {
    id: doc._id.toString(),
    testId: doc.testId,
    suite: doc.suite,
    name: doc.name,
    owner: doc.owner,
    reason: doc.reason,
    createdAt: doc.createdAt.toISOString(),
    releasedAt: doc.releasedAt ? doc.releasedAt.toISOString() : null,
  };
}

export async function listQuarantinesForProject(
  ownerId: string,
  projectId: string,
  state: "active" | "all",
): Promise<PublicQuarantine[]> {
  await getOwnedProject(ownerId, projectId);

  const filter =
    state === "all" ? { projectId } : { projectId, releasedAt: null };
  const docs = await QuarantineModel.find(filter).sort({
    createdAt: -1,
    _id: -1,
  });
  return docs.map(toPublicQuarantine);
}

export async function createQuarantine(
  input: CreateQuarantineInput,
): Promise<PublicQuarantine> {
  await getOwnedProject(input.ownerId, input.projectId);

  const latestResult = await ResultModel.findOne({
    projectId: input.projectId,
    testId: input.testId,
  })
    .sort({ ranAt: -1, _id: -1 })
    .select("suite name");

  if (!latestResult) {
    throw new AppError(404, "NOT_FOUND", "Test not found");
  }

  try {
    const created = await QuarantineModel.create({
      projectId: input.projectId,
      testId: input.testId,
      suite: latestResult.suite,
      name: latestResult.name,
      owner: input.owner,
      reason: input.reason,
      releasedAt: null,
    });
    return toPublicQuarantine(created);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(
        409,
        "ALREADY_QUARANTINED",
        "Test is already quarantined",
      );
    }
    throw err;
  }
}

export async function releaseQuarantine(
  ownerId: string,
  projectId: string,
  quarantineId: string,
): Promise<PublicQuarantine> {
  await getOwnedProject(ownerId, projectId);

  if (!mongoose.isValidObjectId(quarantineId)) {
    throw new AppError(400, "INVALID_ID", "Invalid quarantine id");
  }

  const updated = await QuarantineModel.findOneAndUpdate(
    { _id: quarantineId, projectId, releasedAt: null },
    { $set: { releasedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Active quarantine not found");
  }

  return toPublicQuarantine(updated);
}

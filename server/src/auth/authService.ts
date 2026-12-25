import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { AppError } from "../http/errors.js";
import type { LoginInput, RegisterInput } from "./authSchemas.js";
import { UserModel } from "./userModel.js";

const BCRYPT_COST = 10;
const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

// Precomputed dummy hash so missing-user logins still pay bcrypt compare cost.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("placeholder-password", BCRYPT_COST);

export interface PublicUser {
  id: string;
  name: string;
  email: string;
}

function toPublicUser(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
}): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === 11000
  );
}

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
    });
    return toPublicUser(user);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(
        409,
        "EMAIL_TAKEN",
        "An account with this email already exists",
        { email: "An account with this email already exists" },
      );
    }
    throw err;
  }
}

export async function loginUser(input: LoginInput): Promise<PublicUser> {
  const user = await UserModel.findOne({ email: input.email }).select(
    "+passwordHash",
  );
  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      INVALID_CREDENTIALS_MESSAGE,
    );
  }

  return toPublicUser(user);
}

export async function getUserById(userId: string): Promise<PublicUser | null> {
  if (!mongoose.isValidObjectId(userId)) {
    return null;
  }
  const user = await UserModel.findById(userId);
  return user ? toPublicUser(user) : null;
}

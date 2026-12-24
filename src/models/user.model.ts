import mongoose, { Schema, Document, Model } from "mongoose";
import { UserType } from "../types/user.type";
import { GENRES } from "../configs/genres";

export interface IUser extends UserType, Document {
  _id: mongoose.Types.ObjectId;
  // up to 4 films the user chose to show on their profile, in the order they chose them
  favouriteMovies: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const UserMongoSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select:false -> the hash is never loaded unless a query explicitly asks for it
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ["admin", "user"], default: "user" },
    imageUrl: { type: String },
    preferredGenres: { type: [{ type: String, enum: GENRES }], default: [] },
    onboardingCompleted: { type: Boolean, default: false },
    favouriteMovies: { type: [{ type: Schema.Types.ObjectId, ref: "Movie" }], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      // safety net: even if the hash was loaded, it can never leave the API
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const UserModel: Model<IUser> = mongoose.model<IUser>("User", UserMongoSchema);

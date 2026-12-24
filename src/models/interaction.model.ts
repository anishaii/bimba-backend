import mongoose, { Schema, Document, Model, ObjectId } from "mongoose";
import { InteractionType } from "../types/interaction.type";

export interface IInteraction extends Omit<InteractionType, "userId" | "movieId">, Document {
  _id: mongoose.Types.ObjectId;
  // omit userId and movieId to redefine them as ObjectId references
  userId: ObjectId | string;
  movieId: ObjectId | string;
  createdAt: Date;
  updatedAt: Date;
}

const InteractionMongoSchema = new Schema<IInteraction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
    inWatchlist: { type: Boolean, default: false },
    liked: { type: Boolean, default: false },
    rating: { type: Number, min: 0.5, max: 5, default: null },
    watched: { type: Boolean, default: false },
    watchedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// A user has at most one interaction record per movie.
InteractionMongoSchema.index({ userId: 1, movieId: 1 }, { unique: true });

export const InteractionModel: Model<IInteraction> = mongoose.model<IInteraction>(
  "Interaction",
  InteractionMongoSchema,
);

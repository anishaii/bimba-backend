import mongoose, { Schema, Document, Model } from "mongoose";
import { MovieType } from "../types/movie.type";
import { GENRES } from "../configs/genres";
import { LANGUAGES } from "../configs/languages";

export interface IMovie extends MovieType, Document {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MovieMongoSchema = new Schema<IMovie>(
  {
    title: { type: String, required: true, trim: true },
    titleNepali: { type: String, trim: true },
    year: { type: Number, required: true },
    genres: { type: [{ type: String, enum: GENRES }], required: true },
    language: { type: String, enum: LANGUAGES, required: true },
    director: { type: String, required: true, trim: true },
    cast: { type: [String], default: [] },
    runtimeMinutes: { type: Number },
    synopsis: { type: String, required: true },
    tags: { type: [String], default: [] },
    accolades: { type: [String], default: [] },
    source: { type: String, enum: ["tmdb", "manual"], default: "manual" },
    tmdbId: { type: Number },
    posterUrl: { type: String },
    backdropUrl: { type: String },
    trailerKey: { type: String },
    featured: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

// A TMDB film can only be stored once (films without a tmdbId are ignored by this index)...
MovieMongoSchema.index({ tmdbId: 1 }, { unique: true, sparse: true });
// ...and so can the same title in the same year. This also makes re-running the seed safe.
MovieMongoSchema.index({ title: 1, year: 1 }, { unique: true });

export const MovieModel: Model<IMovie> = mongoose.model<IMovie>("Movie", MovieMongoSchema);

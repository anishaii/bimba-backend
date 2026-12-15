import mongoose from "mongoose";
import { env } from "../configs/env";

export const connectToMongoDB = async (url: string = env.MONGODB_URL) => {
  await mongoose.connect(url);
  console.log("Connected to MongoDB");
};

export const disconnectFromMongoDB = async () => {
  await mongoose.disconnect();
};

import app from "./app";
import { env } from "./configs/env";
import { connectToMongoDB } from "./database/mongodb";

const start = async () => {
  await connectToMongoDB();
  app.listen(env.PORT, () => {
    console.log(`Bimba API running on http://localhost:${env.PORT}`);
  });
};

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

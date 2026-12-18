import express, { Application } from "express";
import cors from "cors";
import { env } from "./configs/env";
import { errorMiddleware, notFoundMiddleware } from "./middlewares/error.middleware";
import userRoutes from "./routes/user.route";
import movieRoutes from "./routes/movie.route";
import adminMovieRoutes from "./routes/admin/movie.route";
import interactionRoutes from "./routes/interaction.route";
import recommendationRoutes from "./routes/recommendation.route";

const app: Application = express();

app.use(cors({ origin: env.CLIENT_URL === "*" ? "*" : env.CLIENT_URL.split(",") }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Bimba API is running" });
});

app.use("/api/auth", userRoutes);
app.use("/api/movie", movieRoutes);
app.use("/api/interaction", interactionRoutes);
app.use("/api/recommendation", recommendationRoutes);

// admin
app.use("/api/admin/movie", adminMovieRoutes);

// must stay at the bottom
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;

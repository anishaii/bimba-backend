import { Router } from "express";
import { MovieController } from "../controllers/movie.controller";
import { optionalAuthMiddleware } from "../middlewares/authorized.middleware";
import { validateObjectId, validateQuery } from "../middlewares/validate.middleware";
import { MovieQueryDTO } from "../dtos/movie.dto";

const movieRouter = Router();
const movieController = new MovieController();

// public. /genres must stay above /:id
movieRouter.get("/genres", movieController.genres);
movieRouter.get("/", optionalAuthMiddleware, validateQuery(MovieQueryDTO), movieController.list);
movieRouter.get("/:id", optionalAuthMiddleware, validateObjectId("id"), movieController.getById);

export default movieRouter;

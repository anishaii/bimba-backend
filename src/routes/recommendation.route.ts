import { Router } from "express";
import { RecommendationController } from "../controllers/recommendation.controller";
import { optionalAuthMiddleware } from "../middlewares/authorized.middleware";
import { validateObjectId, validateQuery } from "../middlewares/validate.middleware";
import { SimilarQueryDTO } from "../dtos/recommendation.dto";

const recommendationRouter = Router();
const recommendationController = new RecommendationController();

// public; logged-in users also get userState (heart / bookmark / rating) on each card
recommendationRouter.get(
  "/similar/:movieId",
  optionalAuthMiddleware,
  validateObjectId("movieId"),
  validateQuery(SimilarQueryDTO),
  recommendationController.similar,
);

export default recommendationRouter;

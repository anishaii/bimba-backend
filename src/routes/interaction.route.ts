import { Router } from "express";
import { InteractionController } from "../controllers/interaction.controller";
import { authorizedMiddleware } from "../middlewares/authorized.middleware";
import { validateBody, validateObjectId, validateQuery } from "../middlewares/validate.middleware";
import { MineQueryDTO, UpdateInteractionDTO } from "../dtos/interaction.dto";

const interactionRouter = Router();
const controller = new InteractionController();

// every interaction needs a logged-in user
interactionRouter.use(authorizedMiddleware);

interactionRouter.get("/mine", validateQuery(MineQueryDTO), controller.mine);
interactionRouter.get("/movie/:movieId", validateObjectId("movieId"), controller.getState);
interactionRouter.put("/:movieId", validateObjectId("movieId"), validateBody(UpdateInteractionDTO), controller.setState);

export default interactionRouter;

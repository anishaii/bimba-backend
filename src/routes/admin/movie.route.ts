import { Router } from "express";
import { AdminMovieController } from "../../controllers/admin/movie.controller";
import { adminMiddleware, authorizedMiddleware } from "../../middlewares/authorized.middleware";
import { validateBody, validateObjectId } from "../../middlewares/validate.middleware";
import { CreateMovieDTO, UpdateMovieDTO } from "../../dtos/movie.dto";

const adminMovieRouter = Router();
const controller = new AdminMovieController();

// everything here: logged in AND admin
adminMovieRouter.use(authorizedMiddleware, adminMiddleware);

adminMovieRouter.post("/create", validateBody(CreateMovieDTO), controller.create);
adminMovieRouter.put("/update/:id", validateObjectId("id"), validateBody(UpdateMovieDTO), controller.update);
adminMovieRouter.delete("/delete/:id", validateObjectId("id"), controller.delete);

export default adminMovieRouter;

import { Router } from "express";
import { AdminUserController } from "../../controllers/admin/user.controller";
import { UserListQueryDTO } from "../../dtos/user.dto";
import { adminMiddleware, authorizedMiddleware } from "../../middlewares/authorized.middleware";
import { validateObjectId, validateQuery } from "../../middlewares/validate.middleware";

const adminUserRouter = Router();
const controller = new AdminUserController();

// everything here: logged in AND admin
adminUserRouter.use(authorizedMiddleware, adminMiddleware);

adminUserRouter.get("/", validateQuery(UserListQueryDTO), controller.list);
adminUserRouter.delete("/delete/:id", validateObjectId("id"), controller.delete);

export default adminUserRouter;

import { Router } from "express";
import { AdminStatsController } from "../../controllers/admin/stats.controller";
import { adminMiddleware, authorizedMiddleware } from "../../middlewares/authorized.middleware";

const adminStatsRouter = Router();
const controller = new AdminStatsController();

// everything here: logged in AND admin (read only)
adminStatsRouter.use(authorizedMiddleware, adminMiddleware);

adminStatsRouter.get("/", controller.get);

export default adminStatsRouter;

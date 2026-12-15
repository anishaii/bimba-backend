import { Router } from "express";
import { UserController } from "../controllers/user.controller";
import { authorizedMiddleware } from "../middlewares/authorized.middleware";
import { authRateLimiter } from "../middlewares/rate-limit.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import {
  ChangePasswordDTO,
  LoginUserDTO,
  OnboardingDTO,
  RegisterUserDTO,
  UpdateProfileDTO,
} from "../dtos/user.dto";

const userRouter = Router();
const userController = new UserController();

userRouter.post("/register", authRateLimiter, validateBody(RegisterUserDTO), userController.register);
userRouter.post("/login", authRateLimiter, validateBody(LoginUserDTO), userController.login);
userRouter.get("/whoami", authorizedMiddleware, userController.whoami);
userRouter.put("/onboarding", authorizedMiddleware, validateBody(OnboardingDTO), userController.completeOnboarding);
userRouter.put("/update", authorizedMiddleware, validateBody(UpdateProfileDTO), userController.updateProfile);
userRouter.put("/change-password", authorizedMiddleware, validateBody(ChangePasswordDTO), userController.changePassword);

export default userRouter;

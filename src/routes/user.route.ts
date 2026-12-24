import { Router } from "express";
import { UserController } from "../controllers/user.controller";
import { authorizedMiddleware } from "../middlewares/authorized.middleware";
import { authRateLimiter } from "../middlewares/rate-limit.middleware";
import { uploadAvatar } from "../middlewares/upload.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import {
  ChangePasswordDTO,
  FavouritesDTO,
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
userRouter.get("/favourites", authorizedMiddleware, userController.getFavourites);
// multipart/form-data with the image in a field named "avatar"
userRouter.put("/avatar", authorizedMiddleware, uploadAvatar, userController.uploadAvatar);
userRouter.delete("/avatar", authorizedMiddleware, userController.removeAvatar);
userRouter.put("/favourites", authorizedMiddleware, validateBody(FavouritesDTO), userController.setFavourites);
userRouter.put("/change-password", authorizedMiddleware, validateBody(ChangePasswordDTO), userController.changePassword);

export default userRouter;

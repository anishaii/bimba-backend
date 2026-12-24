import { Request, Response } from "express";
import { AvatarService } from "../services/avatar.service";
import { UserService } from "../services/user.service";
import { ApiResponseHelper } from "../utils/api-response.util";
import { ImageType } from "../utils/image.util";

const userService = new UserService();
const avatarService = new AvatarService();

// Controllers only translate HTTP <-> service calls. Validation happens in the
// validateBody middleware and errors are handled by the global error middleware.
export class UserController {
  async register(req: Request, res: Response) {
    const result = await userService.register(req.body);
    return ApiResponseHelper.success(res, result, "User registered successfully", 201);
  }

  async login(req: Request, res: Response) {
    const result = await userService.login(req.body);
    return ApiResponseHelper.success(res, result, "Login successful");
  }

  async whoami(req: Request, res: Response) {
    return ApiResponseHelper.success(res, req.user, "User retrieved successfully");
  }

  async completeOnboarding(req: Request, res: Response) {
    const user = await userService.completeOnboarding(req.user!._id.toString(), req.body);
    return ApiResponseHelper.success(res, user, "Onboarding completed");
  }

  async updateProfile(req: Request, res: Response) {
    const user = await userService.updateProfile(req.user!._id.toString(), req.body);
    return ApiResponseHelper.success(res, user, "Profile updated successfully");
  }

  async getFavourites(req: Request, res: Response) {
    const movies = await userService.getFavourites(req.user!._id.toString());
    return ApiResponseHelper.success(res, movies, "Favourite films retrieved successfully");
  }

  async setFavourites(req: Request, res: Response) {
    const movies = await userService.setFavourites(req.user!._id.toString(), req.body);
    return ApiResponseHelper.success(res, movies, "Favourite films updated");
  }

  // profile picture (the image was checked by the uploadAvatar middleware before this runs)
  async uploadAvatar(req: Request, res: Response) {
    const { ext } = res.locals.avatarType as ImageType;
    const user = await avatarService.setAvatar(req.user!._id.toString(), req.file!.buffer, ext);
    return ApiResponseHelper.success(res, user, "Profile picture updated");
  }

  async removeAvatar(req: Request, res: Response) {
    const user = await avatarService.removeAvatar(req.user!._id.toString());
    return ApiResponseHelper.success(res, user, "Profile picture removed");
  }

  async changePassword(req: Request, res: Response) {
    await userService.changePassword(req.user!._id.toString(), req.body);
    return ApiResponseHelper.success(res, null, "Password changed successfully");
  }
}

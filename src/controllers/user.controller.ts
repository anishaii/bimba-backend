import { Request, Response } from "express";
import { UserService } from "../services/user.service";
import { ApiResponseHelper } from "../utils/api-response.util";

const userService = new UserService();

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

  async changePassword(req: Request, res: Response) {
    await userService.changePassword(req.user!._id.toString(), req.body);
    return ApiResponseHelper.success(res, null, "Password changed successfully");
  }
}

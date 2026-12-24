import { Request, Response } from "express";
import { UserListQueryDTO } from "../../dtos/user.dto";
import { AdminUserService } from "../../services/admin-user.service";
import { ApiResponseHelper } from "../../utils/api-response.util";

const adminUserService = new AdminUserService();

export class AdminUserController {
  async list(_req: Request, res: Response) {
    const { data, meta } = await adminUserService.list(res.locals.query as UserListQueryDTO);
    return ApiResponseHelper.success(res, data, "Users retrieved successfully", 200, meta);
  }

  async delete(req: Request, res: Response) {
    await adminUserService.deleteUser(String(req.user!._id), String(req.params.id));
    return ApiResponseHelper.success(res, null, "User deleted successfully");
  }
}

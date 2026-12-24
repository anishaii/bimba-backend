import { UserListQueryDTO } from "../dtos/user.dto";
import { HttpException } from "../exceptions/http-exception";
import { InteractionMongoRepository, UserActivity } from "../repositories/interaction.repository";
import { UserMongoRepository } from "../repositories/user.repository";
import { PaginationMeta } from "../utils/api-response.util";
import { AvatarService } from "./avatar.service";

const userRepository = new UserMongoRepository();
const interactionRepository = new InteractionMongoRepository();
const avatarService = new AvatarService();

const NO_ACTIVITY: UserActivity = { films: 0, watched: 0, rated: 0, liked: 0, watchlist: 0, lastActive: null };

type UserWithActivity = Record<string, unknown> & { activity: UserActivity };

export class AdminUserService {
  // Every account with a few activity numbers, for the admin Users page.
  async list(query: UserListQueryDTO): Promise<{ data: UserWithActivity[]; meta: PaginationMeta }> {
    const { data, total } = await userRepository.search(query);
    const activity =
      data.length > 0
        ? await interactionRepository.getActivityByUsers(data.map((user) => user._id.toString()))
        : new Map<string, UserActivity>();

    return {
      data: data.map((user) => ({ ...user.toJSON(), activity: activity.get(user._id.toString()) ?? NO_ACTIVITY })),
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    };
  }

  // Removes the account, all of its ratings, likes, watchlist and log entries, and the profile picture file.
  // The account itself goes last, so if a step fails the admin can simply try again.
  async deleteUser(adminId: string, id: string): Promise<void> {
    if (adminId === id) throw new HttpException(400, "You cannot delete your own account");

    const user = await userRepository.getUserById(id);
    if (!user) throw new HttpException(404, "User not found");
    if (user.role === "admin") throw new HttpException(403, "Admin accounts cannot be deleted here");

    await interactionRepository.deleteByUserId(id);
    await avatarService.removeAvatar(id);
    const deleted = await userRepository.delete(id);
    if (!deleted) throw new HttpException(404, "User not found");
  }
}

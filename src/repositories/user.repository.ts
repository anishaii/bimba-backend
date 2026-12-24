import { UserModel, IUser } from "../models/user.model";
import { UserListQueryDTO } from "../dtos/user.dto";
import { escapeRegex } from "../utils/regex.util";

// The only layer that talks to the database for users.
export interface IUserRepository {
  getUserById(id: string): Promise<IUser | null>;
  getUserByEmail(email: string): Promise<IUser | null>;
  getUserByUsername(username: string): Promise<IUser | null>;
  getUserByEmailWithPassword(email: string): Promise<IUser | null>;
  getUserByIdWithPassword(id: string): Promise<IUser | null>;
  createUser(user: Partial<IUser>): Promise<IUser>;
  update(id: string, user: Partial<IUser>): Promise<IUser | null>;
  clearImage(id: string): Promise<IUser | null>;
  search(query: UserListQueryDTO): Promise<{ data: IUser[]; total: number }>;
  delete(id: string): Promise<boolean>;
}

export class UserMongoRepository implements IUserRepository {
  async getUserById(id: string): Promise<IUser | null> {
    return UserModel.findById(id);
  }

  async getUserByEmail(email: string): Promise<IUser | null> {
    return UserModel.findOne({ email });
  }

  async getUserByUsername(username: string): Promise<IUser | null> {
    return UserModel.findOne({ username });
  }

  // password is select:false on the schema, so login/change-password must ask for it explicitly
  async getUserByEmailWithPassword(email: string): Promise<IUser | null> {
    return UserModel.findOne({ email }).select("+password");
  }

  async getUserByIdWithPassword(id: string): Promise<IUser | null> {
    return UserModel.findById(id).select("+password");
  }

  async createUser(user: Partial<IUser>): Promise<IUser> {
    return UserModel.create(user);
  }

  async update(id: string, user: Partial<IUser>): Promise<IUser | null> {
    return UserModel.findByIdAndUpdate(id, user, {
      returnDocument: "after",
      runValidators: true,
    });
  }

  // removes the profile picture field completely
  async clearImage(id: string): Promise<IUser | null> {
    return UserModel.findByIdAndUpdate(id, { $unset: { imageUrl: 1 } }, { returnDocument: "after" });
  }

  // admin user list: newest accounts first, optional search on username or email
  async search(query: UserListQueryDTO): Promise<{ data: IUser[]; total: number }> {
    const filter: Record<string, unknown> = {};
    if (query.search) {
      const pattern = escapeRegex(query.search);
      filter.$or = [
        { username: { $regex: pattern, $options: "i" } },
        { email: { $regex: pattern, $options: "i" } },
      ];
    }
    const total = await UserModel.countDocuments(filter);
    const data = await UserModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit);
    return { data, total };
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await UserModel.findByIdAndDelete(id);
    return !!deleted;
  }
}

import { UserModel, IUser } from "../models/user.model";

// The only layer that talks to the database for users.
export interface IUserRepository {
  getUserById(id: string): Promise<IUser | null>;
  getUserByEmail(email: string): Promise<IUser | null>;
  getUserByUsername(username: string): Promise<IUser | null>;
  getUserByEmailWithPassword(email: string): Promise<IUser | null>;
  getUserByIdWithPassword(id: string): Promise<IUser | null>;
  createUser(user: Partial<IUser>): Promise<IUser>;
  update(id: string, user: Partial<IUser>): Promise<IUser | null>;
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
}

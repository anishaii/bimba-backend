import bcrypt from "bcrypt";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../configs/env";
import { HttpException } from "../exceptions/http-exception";
import { IUser } from "../models/user.model";
import { UserMongoRepository } from "../repositories/user.repository";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { InteractionMongoRepository } from "../repositories/interaction.repository";
import { toUserState } from "./interaction.service";
import { UserState } from "../types/interaction.type";
import {
  ChangePasswordDTO,
  FavouritesDTO,
  LoginUserDTO,
  OnboardingDTO,
  RegisterUserDTO,
  UpdateProfileDTO,
} from "../dtos/user.dto";

const userRepository = new UserMongoRepository();
const movieRepository = new MovieMongoRepository();
const interactionRepository = new InteractionMongoRepository();
const SALT_ROUNDS = 10;

export class UserService {
  private signToken(user: IUser): string {
    return jwt.sign({ id: user._id.toString(), role: user.role }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    });
  }

  async register(data: RegisterUserDTO): Promise<{ user: IUser; token: string }> {
    if (await userRepository.getUserByEmail(data.email)) {
      throw new HttpException(409, "Email already exists");
    }
    if (await userRepository.getUserByUsername(data.username)) {
      throw new HttpException(409, "Username already taken");
    }

    const password = await bcrypt.hash(data.password, SALT_ROUNDS);
    // the user is logged in straight away, so the frontend can go to the genre page
    const user = await userRepository.createUser({ ...data, password });
    return { user, token: this.signToken(user) };
  }

  async login(data: LoginUserDTO): Promise<{ user: IUser; token: string }> {
    const user = await userRepository.getUserByEmailWithPassword(data.email);
    const valid = user ? await bcrypt.compare(data.password, user.password) : false;
    // same message for "no such email" and "wrong password" so accounts can't be enumerated
    if (!user || !valid) throw new HttpException(401, "Invalid email or password");
    return { user, token: this.signToken(user) };
  }

  async getUserById(id: string): Promise<IUser> {
    const user = await userRepository.getUserById(id);
    if (!user) throw new HttpException(404, "User not found");
    return user;
  }

  // Genre-picking page shown once after the first registration. Skipping still completes onboarding.
  async completeOnboarding(id: string, data: OnboardingDTO): Promise<IUser> {
    const patch: Partial<IUser> = { onboardingCompleted: true };
    if (!data.skip) patch.preferredGenres = data.preferredGenres;

    const updated = await userRepository.update(id, patch);
    if (!updated) throw new HttpException(404, "User not found");
    return updated;
  }

  async updateProfile(id: string, data: UpdateProfileDTO): Promise<IUser> {
    const current = await userRepository.getUserById(id);
    if (!current) throw new HttpException(404, "User not found");

    if (data.username && data.username !== current.username) {
      if (await userRepository.getUserByUsername(data.username)) {
        throw new HttpException(409, "Username already taken");
      }
    }

    const updated = await userRepository.update(id, data);
    if (!updated) throw new HttpException(404, "User not found");
    return updated;
  }

  // The profile's favourite films as movie cards (with the user's heart / bookmark / rating),
  // in the order the user chose. A film that was deleted since is skipped.
  private async loadFavourites(user: IUser): Promise<Array<Record<string, unknown>>> {
    const ids = user.favouriteMovies.map((id) => id.toString());
    if (ids.length === 0) return [];

    const movies = await movieRepository.getMoviesByIds(ids);
    const movieById = new Map(movies.map((m) => [m._id.toString(), m]));

    const interactions = await interactionRepository.getByUserAndMovies(user._id.toString(), ids);
    const stateByMovie = new Map(
      interactions.map((i) => [String(i.movieId), toUserState(i)] as [string, UserState]),
    );

    return ids
      .map((id) => movieById.get(id))
      .filter((m): m is NonNullable<typeof m> => !!m)
      .map((movie) => ({
        ...movie.toJSON(),
        userState: stateByMovie.get(movie._id.toString()) ?? toUserState(null),
      }));
  }

  async getFavourites(id: string): Promise<Array<Record<string, unknown>>> {
    const user = await userRepository.getUserById(id);
    if (!user) throw new HttpException(404, "User not found");
    return this.loadFavourites(user);
  }

  async setFavourites(id: string, data: FavouritesDTO): Promise<Array<Record<string, unknown>>> {
    const movies = await movieRepository.getMoviesByIds(data.movieIds);
    if (movies.length !== data.movieIds.length) {
      throw new HttpException(404, "One or more films were not found");
    }

    const updated = await userRepository.update(id, {
      favouriteMovies: data.movieIds.map((movieId) => new mongoose.Types.ObjectId(movieId)),
    });
    if (!updated) throw new HttpException(404, "User not found");
    return this.loadFavourites(updated);
  }

  async changePassword(id: string, data: ChangePasswordDTO): Promise<void> {
    const user = await userRepository.getUserByIdWithPassword(id);
    if (!user) throw new HttpException(404, "User not found");

    const valid = await bcrypt.compare(data.currentPassword, user.password);
    if (!valid) throw new HttpException(400, "Current password is incorrect");

    const password = await bcrypt.hash(data.newPassword, SALT_ROUNDS);
    await userRepository.update(id, { password });
  }
}

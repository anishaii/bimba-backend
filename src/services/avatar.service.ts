import fs from "fs/promises";
import path from "path";
import { UPLOAD } from "../configs/upload";
import { HttpException } from "../exceptions/http-exception";
import { IUser } from "../models/user.model";
import { UserMongoRepository } from "../repositories/user.repository";

const userRepository = new UserMongoRepository();

const removeFile = async (fileName: string) => {
  try {
    // basename: only ever touches files inside the avatars folder
    await fs.unlink(path.join(UPLOAD.avatarsDir, path.basename(fileName)));
  } catch {
    // already gone: nothing to do
  }
};

// true when the picture is one of our own uploaded files (not some other link)
const isOwnFile = (imageUrl?: string) => !!imageUrl && imageUrl.startsWith(`${UPLOAD.avatarPublicPrefix}/`);

export class AvatarService {
  // Saves the image under a name the server chooses (never the uploaded file's name) and points the
  // user's imageUrl at it. The old picture file, if it was one of ours, is deleted.
  async setAvatar(userId: string, image: Buffer, ext: string): Promise<IUser> {
    const user = await userRepository.getUserById(userId);
    if (!user) throw new HttpException(404, "User not found");

    await fs.mkdir(UPLOAD.avatarsDir, { recursive: true });
    const fileName = `${userId}-${Date.now()}.${ext}`;
    await fs.writeFile(path.join(UPLOAD.avatarsDir, fileName), image);

    const updated = await userRepository.update(userId, { imageUrl: `${UPLOAD.avatarPublicPrefix}/${fileName}` });
    if (!updated) {
      await removeFile(fileName);
      throw new HttpException(404, "User not found");
    }

    if (isOwnFile(user.imageUrl)) await removeFile(user.imageUrl!);
    return updated;
  }

  async removeAvatar(userId: string): Promise<IUser> {
    const user = await userRepository.getUserById(userId);
    if (!user) throw new HttpException(404, "User not found");

    const updated = await userRepository.clearImage(userId);
    if (!updated) throw new HttpException(404, "User not found");

    if (isOwnFile(user.imageUrl)) await removeFile(user.imageUrl!);
    return updated;
  }
}

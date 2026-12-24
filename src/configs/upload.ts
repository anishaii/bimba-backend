import path from "path";

// Where uploaded files live: poster images for films added by hand (TMDB films use TMDB's own image link)
// and profile pictures.
// Files are stored on the server's disk; only the path goes into the database.
export const UPLOAD = {
  rootDir: path.resolve(process.cwd(), "uploads"),
  postersDir: path.resolve(process.cwd(), "uploads", "posters"),
  // what is saved in movie.posterUrl (the frontend adds the API address in front of it)
  publicPrefix: "/uploads/posters",
  maxPosterBytes: 2 * 1024 * 1024, // 2 MB
  avatarsDir: path.resolve(process.cwd(), "uploads", "avatars"),
  // what is saved in user.imageUrl (the frontend adds the API address in front of it)
  avatarPublicPrefix: "/uploads/avatars",
  maxAvatarBytes: 2 * 1024 * 1024, // 2 MB
};

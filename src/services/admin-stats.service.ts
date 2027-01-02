import { CONCENTRATION_STEPS, SIGNUP_DAYS, STATS_TIMEZONE, TESTER_TARGET, TOP_FILMS } from "../configs/stats";
import { FilmCount, LabelCount, StatsMongoRepository } from "../repositories/stats.repository";

const statsRepository = new StatsMongoRepository();

export interface RankedFilm {
  movieId: string;
  title: string;
  year: number;
  count: number;
}

export interface AdminStats {
  totals: {
    films: number;
    testers: number; // accounts that are not admins
    testerTarget: number;
    testersWhoActed: number;
    ratings: number;
    avgRatingsPerTester: number; // all testers, including those who rated nothing
    filmsWithRatings: number;
    filmsWithoutRatings: number;
  };
  signupsPerDay: { date: string; count: number }[]; // oldest first, days with no sign-up are 0
  mostRated: RankedFilm[];
  mostSaved: RankedFilm[];
  // share of all ratings held by the N most-rated films
  concentration: { top: number; ratings: number; percent: number }[];
  byLanguage: LabelCount[];
  byGenre: LabelCount[];
}

// "2027-01-02" for a moment in time, in Nepal time
const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: STATS_TIMEZONE }).format(date);

export class AdminStatsService {
  // Counts only. No user names or emails, and admin accounts are not counted.
  async getStats(): Promise<AdminStats> {
    const testerIds = await statsRepository.getTesterIds();

    const since = new Date(Date.now() - (SIGNUP_DAYS + 1) * 24 * 60 * 60 * 1000);
    const [films, byLanguage, byGenre, signups, ratingCounts, savedCounts, testersWhoActed] = await Promise.all([
      statsRepository.countFilms(),
      statsRepository.countByLanguage(),
      statsRepository.countByGenre(),
      statsRepository.getSignupsByDay(since),
      statsRepository.getRatingCountsPerFilm(testerIds),
      statsRepository.getSavedCountsPerFilm(testerIds, TOP_FILMS),
      statsRepository.countTestersWhoActed(testerIds),
    ]);

    const mostRatedCounts = ratingCounts.slice(0, TOP_FILMS);
    const titles = await statsRepository.getFilmTitles([...mostRatedCounts, ...savedCounts].map((row) => row.movieId));
    const rank = (rows: FilmCount[]): RankedFilm[] =>
      rows.flatMap((row) => {
        const film = titles.get(row.movieId);
        return film ? [{ movieId: row.movieId, title: film.title, year: film.year, count: row.count }] : [];
      });

    const ratings = ratingCounts.reduce((sum, row) => sum + row.count, 0);
    const concentration = CONCENTRATION_STEPS.filter((top) => top <= ratingCounts.length).map((top) => {
      const held = ratingCounts.slice(0, top).reduce((sum, row) => sum + row.count, 0);
      return { top, ratings: held, percent: ratings > 0 ? Math.round((held / ratings) * 100) : 0 };
    });

    // last SIGNUP_DAYS days ending today, missing days filled with 0
    const perDay = new Map(signups.map((row) => [row.date, row.count]));
    const signupsPerDay = Array.from({ length: SIGNUP_DAYS }, (_unused, index) => {
      const date = dayKey(new Date(Date.now() - (SIGNUP_DAYS - 1 - index) * 24 * 60 * 60 * 1000));
      return { date, count: perDay.get(date) ?? 0 };
    });

    return {
      totals: {
        films,
        testers: testerIds.length,
        testerTarget: TESTER_TARGET,
        testersWhoActed,
        ratings,
        avgRatingsPerTester: testerIds.length > 0 ? Math.round((ratings / testerIds.length) * 10) / 10 : 0,
        filmsWithRatings: ratingCounts.length,
        filmsWithoutRatings: Math.max(0, films - ratingCounts.length),
      },
      signupsPerDay,
      mostRated: rank(mostRatedCounts),
      mostSaved: rank(savedCounts),
      concentration,
      byLanguage,
      byGenre,
    };
  }
}

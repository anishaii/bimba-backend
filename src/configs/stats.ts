// Numbers used by the admin Overview page.
// How many testers the student test is aiming for (fixed before testing, see the survey notes).
export const TESTER_TARGET = 20;
// How many days the sign-up chart covers.
export const SIGNUP_DAYS = 14;
// How many films the ranked lists show.
export const TOP_FILMS = 10;
// The concentration chart asks: what share of all ratings do the top N films hold?
export const CONCENTRATION_STEPS = [1, 3, 5, 10, 20] as const;
// Days are counted in Nepal time so "today" matches the admin's own day.
export const STATS_TIMEZONE = "Asia/Kathmandu";

// Film languages. A fixed list keeps the data consistent for filtering and recommendations.
export const LANGUAGES = [
  "Nepali",
  "Newari",
  "Maithili",
  "Bhojpuri",
  "Tamang",
  "Tharu",
  "Limbu",
  "Rai",
  "Gurung",
  "Magar",
  "Hindi",
  "English",
  "Other",
] as const;

export type Language = (typeof LANGUAGES)[number];

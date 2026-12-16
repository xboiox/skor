import {
  createTournamentSchema,
  parsePlayerList,
  type CreateTournamentInput,
  type Gender,
  type ScoringInput,
} from "@/lib/validation/tournament";

export type FormState = {
  readonly name: string;
  readonly date: string;
  readonly matchType: "americano" | "mexicano";
  readonly courts: number;
  readonly scoringType: "rally" | "tennis";
  readonly totalPoints: 16 | 21 | 24 | 32;
  readonly tennisMode: "first_to" | "total_of";
  readonly tennisGames: number;
  readonly deuce: "golden_point" | "advantage";
  readonly players: readonly string[];
  /** Gender by lower-case name; a missing name = not set. */
  readonly genders: Readonly<Record<string, Gender>>;
};

export type ScoringFormState = Pick<
  FormState,
  "scoringType" | "totalPoints" | "tennisMode" | "tennisGames" | "deuce"
>;

export function toScoringInput(state: ScoringFormState): ScoringInput {
  return state.scoringType === "rally"
    ? { type: "rally", totalPoints: state.totalPoints }
    : { type: "tennis", mode: state.tennisMode, games: state.tennisGames, deuce: state.deuce };
}

export const STEPS = ["Details", "Format", "Players", "Review"] as const;
const REVIEW_STEP = 3;

/** Which top-level fields each step is responsible for. */
const STEP_FIELDS: Record<number, readonly string[]> = {
  0: ["name", "date"],
  1: ["matchType", "courts", "scoring"],
  2: ["players"],
};

export function initialFormState(today: string): FormState {
  return {
    name: "",
    date: today,
    matchType: "americano",
    courts: 2,
    scoringType: "rally",
    totalPoints: 24,
    tennisMode: "first_to",
    tennisGames: 6,
    deuce: "golden_point",
    players: [],
    genders: {},
  };
}

export function toCreateInput(state: FormState): CreateTournamentInput {
  return {
    name: state.name,
    date: state.date,
    matchType: state.matchType,
    courts: state.courts,
    scoring: toScoringInput(state),
    players: state.players.map((name) => ({ name, gender: genderOf(state.genders, name) })),
  };
}

/** Field errors for one step (keyed by path, e.g. "name" or "scoring.games"). The review step checks everything. */
export function stepErrors(state: FormState, step: number): Record<string, string> {
  const result = createTournamentSchema.safeParse(toCreateInput(state));
  if (result.success) return {};

  const fields = STEP_FIELDS[step];
  return result.error.issues.reduce<Record<string, string>>((errors, issue) => {
    const [field] = issue.path.map(String);
    if (!field || (step !== REVIEW_STEP && !fields?.includes(field))) return errors;
    const key = field === "players" ? "players" : issue.path.join(".");
    return key in errors ? errors : { ...errors, [key]: issue.message };
  }, {});
}

export function addPlayers(
  existing: readonly string[],
  text: string,
): { players: string[]; skipped: string[] } {
  const known = new Set(existing.map((name) => name.toLowerCase()));
  const incoming = parsePlayerList(text);
  return {
    players: [...existing, ...incoming.filter((name) => !known.has(name.toLowerCase()))],
    skipped: incoming.filter((name) => known.has(name.toLowerCase())),
  };
}

export function removePlayer(players: readonly string[], index: number): string[] {
  return players.filter((_, i) => i !== index);
}

export function genderOf(genders: FormState["genders"], name: string): Gender | null {
  return genders[name.toLowerCase()] ?? null;
}

/** Sets or (with null) clears a player's gender. */
export function setGender(
  genders: FormState["genders"],
  name: string,
  gender: Gender | null,
): FormState["genders"] {
  const key = name.toLowerCase();
  const rest = Object.fromEntries(Object.entries(genders).filter(([k]) => k !== key));
  return gender ? { ...rest, [key]: gender } : rest;
}

export type GenderCounts = {
  readonly men: number;
  readonly women: number;
  readonly notSet: number;
};

export function genderSummary(
  players: readonly string[],
  genders: FormState["genders"],
): GenderCounts {
  const of = players.map((name) => genderOf(genders, name));
  const count = (value: Gender | null) => of.filter((g) => g === value).length;
  return { men: count("m"), women: count("w"), notSet: count(null) };
}

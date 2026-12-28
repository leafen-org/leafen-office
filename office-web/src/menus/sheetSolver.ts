// Data › Optimization as its side sheet has it (SolverPanel.tsx): what the boxes hold made of a sheet's model and into
// what data.solver takes, and what the engine says of it, which is English, in the screens' words.
import type { MessageKey } from "../i18n";

export type Goal = "max" | "min" | "value";
export type Method = "grg" | "simplex" | "evolutionary";
export type Constraint = { lhs: string; op: string; rhs: string };
/** The numbers its options are, by the engine's names. */
export const options = ["convergence", "integerOptimality", "maxEvaluations", "populationSize", "mutationRate", "generationsWithoutImprovement", "randomSeed"] as const;
export type Option = (typeof options)[number];
export type Model = {
  objective: string; goal: Goal; value: string; variables: string; constraints: Constraint[]; nonNegative: boolean; method: Method; requireBounds: boolean;
} & Record<Option, string>;

export const fresh = (objective = ""): Model => ({
  objective, goal: "max", value: "0", variables: "", constraints: [], nonNegative: true, method: "grg", requireBounds: true,
  convergence: "0.0001", integerOptimality: "0", maxEvaluations: "20000", populationSize: "100", mutationRate: "0.075", generationsWithoutImprovement: "50", randomSeed: "0",
});
/** The options each method goes by. */
export const optionsOf: Record<Method, Option[]> = {
  grg: ["convergence", "integerOptimality", "maxEvaluations"], simplex: ["integerOptimality", "maxEvaluations"],
  evolutionary: ["convergence", "populationSize", "mutationRate", "generationsWithoutImprovement", "randomSeed", "maxEvaluations"],
};
export const optionWords: Record<Option, MessageKey> = {
  convergence: "solver.convergence", integerOptimality: "solver.integerOptimality", maxEvaluations: "solver.maxEvaluations", populationSize: "solver.populationSize",
  mutationRate: "solver.mutationRate", generationsWithoutImprovement: "solver.stall", randomSeed: "solver.randomSeed",
};
/** What a constraint may say: "int" and "bin" ask nothing more. */
export const relations = ["<=", "=", ">=", "int", "bin"] as const;
export const asks = (op: string) => op !== "int" && op !== "bin";

/** A model as the engine tells it, in the boxes. */
export function modelOf(told: unknown): Model | null {
  if (!told || typeof told !== "object") return null;
  const { constraints, goal, method, nonNegative, requireBounds, ...rest } = told as Record<string, unknown>;
  const words = Object.fromEntries(Object.entries(rest).flatMap(([name, value]) => (typeof value === "string" || typeof value === "number" ? [[name, String(value)]] : [])));
  return {
    ...fresh(), ...words, goal: (goal as Goal) ?? "max", method: (method as Method) ?? "grg", nonNegative: nonNegative !== false, requireBounds: requireBounds !== false,
    constraints: ((constraints as unknown[]) ?? []).flatMap((one): Constraint[] => {
      if (typeof one !== "string") return one && typeof one === "object" ? [Object.fromEntries(["lhs", "op", "rhs"].map((part) => [part, String((one as Record<string, unknown>)[part] ?? "")])) as Constraint] : [];
      const [, lhs, op, rhs = ""] = /^(.*?)\s*(<=|>=|=|\bint\b|\bbin\b)\s*(.*)$/u.exec(one) ?? [];
      return lhs ? [{ lhs, op, rhs }] : [];
    }),
  };
}

/** What the command takes, or what the boxes lack. */
export function toldModel(model: Model): { params: object } | { lacks: MessageKey } {
  const number = (words: string) => (words.trim() && Number.isFinite(Number(words)) ? Number(words) : null);
  if (!model.objective.trim()) return { lacks: "solver.lacksObjective" };
  if (!model.variables.trim()) return { lacks: "solver.lacksVariables" };
  if (model.constraints.some(({ lhs, op, rhs }) => !lhs.trim() || (asks(op) && !rhs.trim()))) return { lacks: "solver.lacksConstraint" };
  const value = model.goal === "value" ? number(model.value) : 0;
  const chosen = options.map((name) => [name, number(model[name])] as const);
  if (value === null || chosen.some(([, one]) => one === null)) return { lacks: "solver.lacksNumber" };
  return { params: {
    objective: model.objective.trim(), goal: model.goal, value, variables: model.variables.trim(), nonNegative: model.nonNegative, method: model.method, requireBounds: model.requireBounds,
    ...Object.fromEntries(chosen),
    constraints: model.constraints.map(({ lhs, op, rhs }) => (asks(op) ? { lhs: lhs.trim(), op, rhs: number(rhs) ?? rhs.trim().replace(/^=/u, "") } : { lhs: lhs.trim(), op })),
  } };
}

export type Solved = {
  status: string; message: string; objective: number | null; changed: boolean; values: Record<string, number>; original: Record<string, number>; model: object;
};
/** How a run ended, by the engine's name for it. */
const ended: Record<string, MessageKey> = {
  optimal: "solver.optimal", converged: "solver.converged", cannotImprove: "solver.cannotImprove", iterationLimit: "solver.iterationLimit", infeasible: "solver.infeasible",
  unbounded: "solver.unbounded", notLinear: "solver.notLinear",
};
export const endedAs = ({ status }: Solved): MessageKey => ended[status] ?? "solver.failed";
/** Whether it left values in the cells to keep. */
export const hasValues = ({ values }: Solved) => Object.keys(values).length > 0;

/** The sheet a solution is on, as the engine names its objective: '큰 표'!I3. */
export const sheetOf = ({ model }: Solved): string | null => {
  const [, quoted, plain] = /^(?:'((?:[^']|'')*)'|([^!]+))!/u.exec(String((model as { objective?: string }).objective ?? "")) ?? [];
  return quoted?.replaceAll("''", "'") ?? plain ?? null;
};

/** What the engine refuses in what was asked, by its own words. */
const refused: [RegExp, MessageKey][] = [
  [/objective cell must contain a formula/iu, "solver.objectiveFormula"], [/objective must be a single cell/iu, "solver.objectiveOne"],
  [/variable cells must hold constants/iu, "solver.variablesConstant"], [/variable cells must be a reference/iu, "solver.lacksVariables"],
  [/needs a lower and an upper bound/iu, "solver.needsBounds"], [/not a constraint/iu, "solver.lacksConstraint"], [/already holds data/iu, "solver.savedOver"],
  [/sensitivity report doesn.t apply|report.*needs? /iu, "solver.noReport"], [/doesn.t start a complete model|no formula before/iu, "solver.noModelThere"],
];
export const refusedAs = (error: unknown): MessageKey | null => refused.find(([words]) => words.test(String((error as Error | null)?.message ?? error)))?.[1] ?? null;

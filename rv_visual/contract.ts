export type Run = { case_id: "hardness-v1"; replay: boolean };
export type Status = { run_id: string };
export type Confirm = Status & { decision: "accept_correction" };
export type Payload = {
  "scientific-run": Run;
  "scientific-status": Status;
  "scientific-confirm": Confirm;
};
export type Metrics = {
  n: number;
  missing: number;
  invalid: number;
  mae: number;
  rmse: number;
  bias: number;
  r2: number | null;
  unit: "HV";
};
export type Result = {
  fields: ("drop" | "local_measurement" | "local_prediction")[];
  metrics: Metrics;
  claim_check: {
    claimed: number;
    actual: number;
    unit: "HV";
    matches: boolean;
  };
  chart_spec: {
    kind: "scatter";
    unit: "HV";
    points: { measured: number; predicted: number }[];
  };
};
export type Reply = Status & {
  version: "1";
  mode: "rules" | "mock" | "replay" | "8080" | "18088";
  status:
    | "running"
    | "needs_review"
    | "failed"
    | "awaiting_confirmation"
    | "completed";
  completed: boolean;
  result: Result | null;
  error: "timeout" | "unavailable" | "review" | "expired" | "busy" | null;
  queue_ms: number;
  inference_ms: number;
};
export const cleared = (r: Reply) =>
  r.version === "1" &&
  (r.mode === "8080" || r.mode === "18088") &&
  r.status === "completed" &&
  r.completed &&
  r.result?.claim_check.matches === false;

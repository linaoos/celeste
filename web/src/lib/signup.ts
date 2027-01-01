import { z } from "zod";

export const signupRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(72),
});

export const signupOkSchema = z.object({
  kind: z.literal("ok"),
});

export const signupErrorSchema = z.object({
  kind: z.enum(["exists", "invalid", "failed"]),
});

export type SignupRequest = z.infer<typeof signupRequestSchema>;
export type SignupOk = z.infer<typeof signupOkSchema>;
export type SignupError = z.infer<typeof signupErrorSchema>;

export type SignupOutcome =
  | { kind: "ok" }
  | { kind: "exists" }
  | { kind: "invalid" }
  | { kind: "failed" };

export function signupOutcome(value: unknown): SignupOutcome {
  const ok = signupOkSchema.safeParse(value);
  if (ok.success) return ok.data;
  const error = signupErrorSchema.safeParse(value);
  if (error.success) return error.data;
  return { kind: "failed" };
}

export function signupErrorMessage(outcome: SignupOutcome): "exists" | "failed" | null {
  switch (outcome.kind) {
    case "ok":
      return null;
    case "exists":
      return "exists";
    case "invalid":
    case "failed":
      return "failed";
    default: {
      const exhaustive: never = outcome;
      return exhaustive;
    }
  }
}

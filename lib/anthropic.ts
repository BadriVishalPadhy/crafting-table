import Anthropic from "@anthropic-ai/sdk";

const g = globalThis as unknown as { __anthropic?: Anthropic };

export function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  g.__anthropic ??= new Anthropic({ maxRetries: 1, timeout: 120_000 });
  return g.__anthropic;
}

/** Chosen by the user: Sonnet 5.5 for every generation. */
export const GEN_MODEL = "claude-sonnet-5-5";

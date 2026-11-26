// Static import so the Forge bundler includes the SDK. Loaded lazily from ./index so a missing/unapproved
// llm module can never crash the resolvers: the provider simply reports itself unavailable.
import { chat, list } from "@forge/llm";

export const realLlm = {
  chat: (prompt: Parameters<typeof chat>[0]) => chat(prompt),
  list: () => list(),
};

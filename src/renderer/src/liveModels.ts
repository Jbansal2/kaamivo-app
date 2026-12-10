import { setLiveModels, type ProviderId } from "@shared/models";
import type { AccountsStatus } from "@shared/types";

/** Puts the models found on this PC (Ollama, LM Studio) into the model lists. */
export function applyLiveModels(found: AccountsStatus) {
  for (const [id, info] of Object.entries(found ?? {}))
    if (info?.models?.length) setLiveModels(id as ProviderId, info.models);
}

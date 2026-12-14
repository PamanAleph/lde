import { KIND_LABEL, type SignalKind } from "@/shared/domain";

export const KINDS: SignalKind[] = ["D4", "D1", "D1_VERIFY", "D2", "D3", "WEAK"];

export const kindName = (k: SignalKind) => (/^D\d$/.test(k) ? `${k} ${KIND_LABEL[k]}` : KIND_LABEL[k]);

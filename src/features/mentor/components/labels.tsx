import { KIND_LABEL, type SignalKind, type Verdict } from "@/shared/domain";

export const KIND_CODE: Record<SignalKind, string> = {
  D1: "D1",
  D1_VERIFY: "?",
  D2: "D2",
  D3: "D3",
  D4: "D4",
  WEAK: "",
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  agree: "Kamu setuju",
  disagree: "Kamu tidak setuju",
  wrong_label: "Ditandai label salah",
  done: "Sudah dilakukan",
};

export const VERDICT_ACTION: { value: Verdict; label: string }[] = [
  { value: "agree", label: "Setuju" },
  { value: "disagree", label: "Tidak setuju" },
  { value: "wrong_label", label: "Label salah" },
  { value: "done", label: "Sudah dilakukan" },
];

export function KindChip({ kind }: { kind: SignalKind }) {
  const warn = kind === "D1_VERIFY";
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full py-1 pr-2.5 pl-1 text-[13px] font-medium ${
        warn ? "bg-[color-mix(in_oklab,var(--warning)_14%,var(--surface))]" : "bg-surface-muted"
      }`}
    >
      {KIND_CODE[kind] ? (
        <span className={`rounded-[3px] px-1.5 font-mono text-xs text-background ${warn ? "bg-warning" : "bg-foreground"}`}>
          {KIND_CODE[kind]}
        </span>
      ) : (
        <span aria-hidden="true" className="ml-1.5 size-2.5 rounded-[2px] bg-segment-weak" />
      )}
      {KIND_LABEL[kind]}
    </span>
  );
}

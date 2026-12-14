"use client";

import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import type { AdminOverview } from "../types";
import { kindName } from "./labels";

export function AgreementTable({ rows }: { rows: AdminOverview["agreement"]["byKind"] }) {
  return (
    <SortableDataTable
      caption="Keputusan mentor per deteksi"
      rows={rows}
      rowKey="kind"
      itemName={{ one: "deteksi", other: "deteksi" }}
      emptyMessage="Belum ada keputusan mentor"
      columns={[
        { key: "kind", label: "Deteksi", render: (_, r) => kindName(r.kind) },
        { key: "agree", label: "Setuju", numeric: true, sortable: true },
        { key: "disagree", label: "Tidak setuju", numeric: true, sortable: true },
        { key: "wrongLabel", label: "Label salah", numeric: true, sortable: true },
      ]}
    />
  );
}

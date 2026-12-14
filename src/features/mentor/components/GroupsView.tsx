"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AvatarGroup } from "@/components/arc/avatar-group/avatar-group";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Panel } from "@/shared/ui/Panel";
import { markGroupDone } from "../actions";
import type { Group } from "../types";

function GroupCard({ group }: { group: Group }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Panel className="flex flex-wrap gap-8">
      <div className="min-w-0 flex-[1_1_360px]">
        <p className="flex flex-wrap gap-2.5 text-[13px] text-text-secondary">
          <span className="font-mono">{group.code}</span>
          <span>{group.topicName}</span>
        </p>
        <h2 className="mt-2.5 text-xl">{group.label}</h2>
        <p className="mt-2 font-mono">{group.example}</p>
        <p className="mt-2 text-[13px] text-text-secondary">
          {group.wrongAnswers} jawaban salah dari {group.members.length} siswa
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <AvatarGroup members={group.members.map((m) => ({ name: m.name }))} max={6} size="sm" label="Anggota kelompok" />
          <ul className="flex flex-wrap gap-x-3 text-sm">
            {group.members.map((m) => (
              <li key={m.studentId}>
                <Link className="inline-flex min-h-8 items-center text-accent" href={`/mentor/students/${m.studentId}`}>
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-[1_1_280px] flex-col items-start gap-2">
        <p className="text-[13px] text-text-secondary">Saran kegiatan</p>
        <p className="text-sm">{group.activity}</p>
        <p className="text-[13px] text-text-secondary">Cara cek: {group.howToCheck}</p>
        {group.done || count !== null ? (
          <p role="status" className="mt-auto text-sm">
            <strong>Sudah dilakukan</strong>
            {count !== null ? (
              <span className="text-text-secondary"> · {count} kartu sinyal diberi keputusan &quot;sudah dilakukan&quot;</span>
            ) : null}
          </p>
        ) : (
          <Button
            className="mt-auto"
            variant="secondary"
            loading={pending}
            onClick={() =>
              start(async () => {
                const result = await markGroupDone(group.topicId, group.code);
                if (result.ok) {
                  setCount(result.data.count);
                  router.refresh();
                } else setError(result.error.message);
              })
            }
          >
            Tandai sudah dilakukan
          </Button>
        )}
        {error ? (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}

export function GroupsView({ groups }: { groups: Group[] }) {
  return (
    <>
      <PageHeader
        title="Kelompok remedial"
        description="Siswa dikelompokkan menurut kesalahan berpikir yang sama, supaya satu sesi kecil bisa membantu beberapa orang sekaligus. Hanya penanda D4 dengan keyakinan perkiraan atau tinggi."
      />
      <div className="mt-6 flex flex-col gap-4">
        {groups.length === 0 ? (
          <EmptyState title="Belum ada kelompok" description="Kelompok muncul saat minimal 2 siswa berbagi kesalahan yang sama." />
        ) : (
          groups.map((g) => <GroupCard key={`${g.topicId}-${g.code}`} group={g} />)
        )}
      </div>
    </>
  );
}

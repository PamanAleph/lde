import type { Role } from "@/shared/domain";

export type DemoStep = { label: string; time: string; role: Role | null; path: string };

export const DEMO_STEPS: DemoStep[] = [
  { label: "Pembuka", time: "1 mnt", role: null, path: "/" },
  { label: "Penyusun soal", time: "1 mnt", role: "author", path: "/author" },
  { label: "Siswa mengerjakan", time: "2 mnt", role: "student", path: "/student" },
  { label: "Umpan balik siswa", time: "1 mnt", role: "student", path: "/student/sessions" },
  { label: "Mentor", time: "3 mnt", role: "mentor", path: "/mentor" },
  { label: "Ringkasan keluarga", time: "30 dtk", role: "mentor", path: "/mentor/family" },
  { label: "Manajemen", time: "1 mnt", role: "admin", path: "/admin/rules" },
  { label: "Penutup", time: "30 dtk", role: null, path: "/" },
];

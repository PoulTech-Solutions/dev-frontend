import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createStaffTask,
  createStaffTaskType,
  fetchStaffTaskSummary,
  listStaffTaskTypes,
  listStaffTasks,
  type StaffTaskKind,
} from "../services/adminService";

export function useStaffTasks(
  enabled = true,
  staffUserId?: string | null,
  filters?: { q?: string; kind?: StaffTaskKind },
) {
  const q = filters?.q?.trim() ?? "";
  const kind = filters?.kind || undefined;
  return useQuery({
    queryKey: ["admin", "staff-tasks", "list", staffUserId ?? "all", q, kind ?? ""],
    queryFn: () =>
      listStaffTasks({
        limit: 50,
        offset: 0,
        staff_user_id: staffUserId || undefined,
        q: q || undefined,
        kind,
      }),
    enabled,
    staleTime: 10_000,
  });
}

export function useStaffTaskSummary(enabled = true) {
  return useQuery({
    queryKey: ["admin", "staff-tasks", "summary"],
    queryFn: fetchStaffTaskSummary,
    enabled,
    staleTime: 10_000,
  });
}

export function useStaffTaskTypes(enabled = true) {
  return useQuery({
    queryKey: ["admin", "staff-task-types"],
    queryFn: listStaffTaskTypes,
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateStaffTaskType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (label: string) => createStaffTaskType(label),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "staff-task-types"] });
    },
  });
}

export function useCreateStaffTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: string; note: string; subject?: string | null }) =>
      createStaffTask(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "staff-tasks"] });
    },
  });
}

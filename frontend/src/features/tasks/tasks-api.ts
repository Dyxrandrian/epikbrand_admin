import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import type { ArchivedValue } from '@/components/data/filter-bar';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type Task = Schemas['Task'];
export type TaskDetail = Schemas['TaskDetail'];
export type TaskKanban = Schemas['TaskKanban'];
export type TaskCalendar = Schemas['TaskCalendar'];
export type TaskMine = Schemas['TaskMine'];
export type TaskComment = Schemas['TaskComment'];
export type TaskPerson = Schemas['TaskPerson'];
export type TaskLabel = Schemas['TaskLabel'];
export type CreateTaskInput = Schemas['CreateTaskDto'];
export type UpdateTaskInput = Schemas['UpdateTaskDto'];
export type BulkTasksInput = Schemas['BulkTasksDto'];

export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const MINE_GROUPS = [
  'overdue',
  'today',
  'this_week',
  'later',
  'no_date',
  'completed',
] as const;
export type MineGroup = (typeof MINE_GROUPS)[number];

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && (TASK_STATUSES as readonly string[]).includes(value);
}

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && (TASK_PRIORITIES as readonly string[]).includes(value);
}

/* ---------- Clés de cache (R20) ---------- */

export interface TasksListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  archived?: ArchivedValue;
  project_id?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee_id?: string;
  label_id?: string;
  overdue?: boolean;
}

export interface KanbanParams {
  project_id: string;
  assignee_id?: string;
  label_id?: string;
  priority?: TaskPriority;
}

export interface CalendarParams {
  from: string;
  to: string;
  project_id?: string;
  assignee_id?: string;
}

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (params: TasksListParams) => [...taskKeys.lists(), params] as const,
  kanban: (params: KanbanParams) => [...taskKeys.all, 'kanban', params] as const,
  calendar: (params: CalendarParams) => [...taskKeys.all, 'calendar', params] as const,
  mine: (includeDone: boolean) => [...taskKeys.all, 'mine', includeDone] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
  comments: (id: string, page: number) => [...taskKeys.detail(id), 'comments', page] as const,
  labels: ['labels', 'task-options'] as const,
};

/* ---------- Lectures ---------- */

export function useTasksList(params: Omit<TasksListParams, 'per_page'> & { per_page?: number }) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: taskKeys.list(query),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/tasks', {
          params: { query: { ...query, top_level: true, include: ['project'] } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useTaskKanban(params: KanbanParams) {
  return useQuery({
    queryKey: taskKeys.kanban(params),
    queryFn: async () => unwrap(await api.GET('/tasks/kanban', { params: { query: params } })),
    placeholderData: keepPreviousData,
  });
}

export function useTaskCalendar(params: CalendarParams | null) {
  return useQuery({
    queryKey: taskKeys.calendar(params ?? { from: '', to: '' }),
    queryFn: async () =>
      unwrap(
        await api.GET('/tasks/calendar', { params: { query: params ?? { from: '', to: '' } } }),
      ),
    enabled: params !== null,
    placeholderData: keepPreviousData,
  });
}

export function useMyTasks(includeDone: boolean) {
  return useQuery({
    queryKey: taskKeys.mine(includeDone),
    queryFn: async () =>
      unwrap(await api.GET('/tasks/mine', { params: { query: { include_done: includeDone } } })),
  });
}

export function useTask(id: string | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? ''),
    queryFn: async () =>
      unwrap(await api.GET('/tasks/{id}', { params: { path: { id: id ?? '' } } })),
    enabled: id !== null,
  });
}

export const COMMENTS_PER_PAGE = 50;

export function useTaskComments(taskId: string, page: number) {
  return useQuery({
    queryKey: taskKeys.comments(taskId, page),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/tasks/{taskId}/comments', {
          params: { path: { taskId }, query: { page, per_page: COMMENTS_PER_PAGE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** Étiquettes de l'entreprise (liste courte, gérée dans Réglages › Listes). */
export function useLabels() {
  return useQuery({
    queryKey: taskKeys.labels,
    queryFn: async () =>
      unwrapPage(await api.GET('/labels', { params: { query: { per_page: 100, sort: 'name' } } }))
        .items,
    staleTime: 5 * 60_000,
  });
}

/* ---------- Écritures ---------- */

/**
 * Une tâche modifiée change aussi son projet (avancement, équipe) : tout ce qui touche aux tâches
 * et aux projets est relu. Clé `projects` écrite en clair pour ne pas dépendre du module Projets.
 */
export function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
  };
}

export function useCreateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async (body: CreateTaskInput) => unwrap(await api.POST('/tasks', { body })),
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateTaskInput }) =>
      unwrap(await api.PATCH('/tasks/{id}', { params: { path: { id } }, body })),
    onSuccess: invalidate,
  });
}

export function useArchiveTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, archive }: { id: string; archive: boolean }) =>
      unwrap(
        archive
          ? await api.POST('/tasks/{id}/archive', { params: { path: { id } } })
          : await api.POST('/tasks/{id}/restore', { params: { path: { id } } }),
      ),
    onSuccess: invalidate,
  });
}

export function useDuplicateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, title }: { id: string; title?: string }) =>
      unwrap(
        await api.POST('/tasks/{id}/duplicate', {
          params: { path: { id } },
          body: title ? { title } : {},
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useAddAssignees() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, userIds }: { id: string; userIds: string[] }) =>
      unwrap(
        await api.POST('/tasks/{id}/assignees', {
          params: { path: { id } },
          body: { user_ids: userIds },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useRemoveAssignee() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, userId }: { id: string; userId: string }) =>
      unwrapVoid(
        await api.DELETE('/tasks/{id}/assignees/{userId}', { params: { path: { id, userId } } }),
      ),
    onSuccess: invalidate,
  });
}

export function useSetTaskLabels() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ id, labelIds }: { id: string; labelIds: string[] }) =>
      unwrap(
        await api.PUT('/tasks/{id}/labels', {
          params: { path: { id } },
          body: { label_ids: labelIds },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useBulkTasks() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async (body: BulkTasksInput) => unwrap(await api.POST('/tasks/bulk', { body })),
    onSuccess: invalidate,
  });
}

/* ---------- Kanban : déplacement optimiste avec retour arrière ---------- */

export interface MoveTaskInput {
  task: Task;
  status: TaskStatus;
  /** Carte qui précède dans la colonne cible ; null = tout en haut. */
  afterTaskId: string | null;
  /** Tableau tel qu'il doit s'afficher tout de suite. */
  board: TaskKanban;
}

function replaceTask(board: TaskKanban, task: Task): TaskKanban {
  return {
    ...board,
    columns: board.columns.map((column) => ({
      ...column,
      tasks: column.tasks.map((card) => (card.id === task.id ? task : card)),
    })),
  };
}

/**
 * La carte change de place immédiatement ; si le serveur refuse (droits, version, réseau), le
 * tableau revient exactement à son état d'avant et l'erreur est signalée par l'appelant.
 */
export function useMoveTask(params: KanbanParams) {
  const queryClient = useQueryClient();
  const key = taskKeys.kanban(params);
  return useMutation({
    mutationFn: async ({ task, status, afterTaskId }: MoveTaskInput) =>
      unwrap(
        await api.PATCH('/tasks/{id}/move', {
          params: { path: { id: task.id } },
          body: { version: task.version, status, after_task_id: afterTaskId },
        }),
      ),
    onMutate: async ({ board }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskKanban>(key);
      queryClient.setQueryData<TaskKanban>(key, board);
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData<TaskKanban>(key, context.previous);
    },
    onSuccess: (task) => {
      // Nouvelle version tout de suite : un second déplacement rapide ne part pas en conflit.
      queryClient.setQueryData<TaskKanban>(key, (board) =>
        board ? replaceTask(board, task) : board,
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

/* ---------- Commentaires ---------- */

export function useAddComment(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { content: string; mentioned_user_ids: string[] }) =>
      unwrap(await api.POST('/tasks/{taskId}/comments', { params: { path: { taskId } }, body })),
    onSuccess: () => {
      // Le compteur de commentaires des cartes change aussi.
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useUpdateComment(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: { content: string; mentioned_user_ids: string[] };
    }) => unwrap(await api.PATCH('/task-comments/{id}', { params: { path: { id } }, body })),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: [...taskKeys.detail(taskId), 'comments'] }),
  });
}

export function useDeleteComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/task-comments/{id}', { params: { path: { id } } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: taskKeys.all }),
  });
}

/* ---------- Personnes (mentions, responsables) ---------- */

export async function searchPeople(q: string): Promise<TaskPerson[]> {
  const { items } = unwrapPage(
    await api.GET('/users', { params: { query: { q: q || undefined, per_page: 8 } } }),
  );
  return items.flatMap((user) =>
    user.id ? [{ id: user.id, name: user.name ?? '', avatar_url: user.avatar_url ?? null }] : [],
  );
}

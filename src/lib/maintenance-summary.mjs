/**
 * Maintenance summary and filters use date-only ISO strings so comparison does
 * not shift due dates across browser time zones.
 *
 * @typedef {{ PropertyId: string, Priority?: string, Status: string, DueDate: string | null }} MaintenanceTaskLike
 */

const activeStatuses = new Set(['OPEN', 'IN_PROGRESS', 'BLOCKED']);

/** @param {MaintenanceTaskLike} task */
export const isActiveTask = task => activeStatuses.has(task.Status);

/** @param {MaintenanceTaskLike} task @param {string} today */
export const isOverdueTask = (task, today) =>
  isActiveTask(task) && Boolean(task.DueDate && task.DueDate < today);

/** @param {MaintenanceTaskLike[]} tasks @param {string} today */
export function summarizeMaintenance(tasks, today) {
  const active = tasks.filter(isActiveTask);
  return {
    total: tasks.length,
    active: active.length,
    overdue: active.filter(t => isOverdueTask(t, today)).length,
    completed: tasks.filter(t => t.Status === 'COMPLETED').length,
    scheduled: active.filter(t => t.DueDate !== null).length,
  };
}

/**
 * Keep the full input record type in the result so maintenance task fields
 * remain typed when the filtered list is rendered in React.
 *
 * @template {MaintenanceTaskLike} T
 * @param {T[]} tasks
 * @param {{ propertyId?: string, status?: string, priority?: string, today: string }} filters
 * @returns {T[]}
 */
export function filterMaintenance(tasks, { propertyId = '', status = 'ACTIVE', priority = '', today }) {
  return tasks.filter(task => {
    if (propertyId && task.PropertyId !== propertyId) return false;
    if (priority && task.Priority !== priority) return false;
    if (status === 'ACTIVE') return isActiveTask(task);
    if (status === 'OVERDUE') return isOverdueTask(task, today);
    if (status === 'COMPLETED' || status === 'CANCELLED') return task.Status === status;
    if (status === 'ALL') return true;
    return false;
  });
}

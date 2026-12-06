/** Business-day-free maintenance status and due-date helpers.
 * Compare ISO YYYY-MM-DD dates to avoid timezone drift in day-level due dates.
 */
const activeStatuses = new Set(['OPEN', 'IN_PROGRESS', 'BLOCKED']);
export const isActiveTask = task => activeStatuses.has(task.Status);
export const isOverdueTask = (task, today) =>
  isActiveTask(task) && Boolean(task.DueDate && task.DueDate < today);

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

export function filterMaintenance(tasks, { propertyId = '', status = 'ACTIVE', today } = {}) {
  return tasks.filter(task => {
    if (propertyId && task.PropertyId !== propertyId) return false;
    if (status === 'ACTIVE') return isActiveTask(task);
    if (status === 'OVERDUE') return isOverdueTask(task, today);
    if (status === 'COMPLETED') return task.Status === 'COMPLETED';
    if (status === 'ALL') return true;
    return false;
  });
}

import type { Dispatch, SetStateAction } from 'react';
import type { DemoDataset, Reminder } from '../domain/model';

export const initialWorkList = {
  search: '', attentionOnly: false, destination: 'all', employer: 'all', status: 'all', urgency: 'all', detailed: false, page: 0,
};

export type WorkListState = typeof initialWorkList;
export type WorkListContext = {
  workList: WorkListState;
  setWorkList: Dispatch<SetStateAction<WorkListState>>;
};

export function selectWorkList(data: DemoDataset, reminders: Reminder[], filters: WorkListState) {
  const workers = new Map(data.workers.map(worker => [worker.id, worker]));
  const byPlacement = new Map<string, { priority: number; reminders: Reminder[] }>();
  reminders.forEach((reminder, priority) => {
    const group = byPlacement.get(reminder.caseId);
    if (group) group.reminders.push(reminder);
    else byPlacement.set(reminder.caseId, { priority, reminders: [reminder] });
  });
  const search = filters.search.trim().toLowerCase();
  const placementNumber = /^#?(\d+)$/.exec(search);

  return data.cases.flatMap(placement => {
    const worker = workers.get(placement.workerId)!;
    const group = byPlacement.get(placement.id);
    const matchesSearch = [worker.name, worker.passport, placement.lmsId, String(placement.number)].some(value => value.toLowerCase().includes(search)) ||
      (placementNumber && Number(placementNumber[1]) === placement.number);
    const matchesUrgency = filters.urgency === 'all' || (filters.urgency === 'none' ? !group : group?.reminders.some(reminder => reminder.severity === filters.urgency));
    if (!matchesSearch || !matchesUrgency || (filters.attentionOnly && !group) ||
      (filters.destination !== 'all' && filters.destination !== placement.destination) ||
      (filters.employer !== 'all' && filters.employer !== placement.employerType) ||
      (filters.status !== 'all' && filters.status !== placement.lmsStatus)) return [];
    return [{ placement, worker, reminder: group?.reminders[0], priority: group?.priority ?? reminders.length }];
  }).sort((first, second) => first.priority - second.priority || first.placement.number - second.placement.number);
}

export type WorkListRow = ReturnType<typeof selectWorkList>[number];

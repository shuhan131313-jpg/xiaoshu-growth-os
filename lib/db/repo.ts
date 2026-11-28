import Dexie, { type Table, type UpdateSpec } from "dexie";
import { db } from "./db";

/** 通用 CRUD 工厂：所有模块共用，避免重复样板 */
export function repo<T>(table: Table<T, number>) {
  return {
    all: () => table.toArray(),
    whereDate: (date: string) => table.where("date").equals(date).toArray(),
    get: (id: number) => table.get(id),
    add: (item: T) => table.add(item),
    put: (item: T) => table.put(item),
    update: (id: number, patch: Partial<T>) =>
      table.update(id, patch as UpdateSpec<T>),
    delete: (id: number) => table.delete(id),
    clear: () => table.clear(),
  };
}

export const repos = {
  dailyTasks: repo(db.dailyTasks),
  exercise: repo(db.exercise),
  reading: repo(db.reading),
  research: repo(db.research),
  experiment: repo(db.experiment),
  gratitude: repo(db.gratitude),
  spark: repo(db.spark),
  weight: repo(db.weight),
  bowel: repo(db.bowel),
  growth: repo(db.growth),
  settings: repo(db.settings),
  account: repo(db.account),
  timeThread: repo(db.timeThread),
  timeCell: repo(db.timeCell),
  timeMerge: repo(db.timeMerge),
  timeBlocks: repo(db.timeBlocks),
  period: repo(db.period),
  todo: repo(db.todo),
  dailyMain: repo(db.dailyMain),
  milestones: repo(db.milestones),
  foodRecords: repo(db.foodRecords),
  recentBooks: repo(db.recentBooks),
  phone: repo(db.phone),
};

export type Repo = ReturnType<typeof repo>;

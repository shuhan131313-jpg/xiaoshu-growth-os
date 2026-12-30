import Dexie, { type Table } from "dexie";
import type { FoodRecordData } from "../food-rules";

export interface DailyTask {
  id?: number;
  date: string; // YYYY-MM-DD
  key: string; // exercise | reading | ...
  done: boolean;
}

export interface ExerciseRecord {
  id?: number;
  date: string;
  project: string;
  duration: number; // 分钟
  note?: string;
  createdAt: number;
}

export interface ReadingRecord {
  id?: number;
  date: string;
  book?: string;
  duration: number;
  feeling?: string;
  createdAt: number;
}

export interface EnglishRecord {
  id?: number;
  date: string;
  title?: string;
  content?: string;
  createdAt: number;
}

export interface ResearchRecord {
  id?: number;
  date: string;
  duration: number;
  summary?: string;
  /** 新记录可选的专注分类；旧记录没有该字段时视为未分类。 */
  category?: "数据" | "论文" | "申博" | "求职";
  /** 旧记录没有该字段时仍按普通历史记录读取。 */
  source?: "timer" | "manual";
  createdAt: number;
}

export interface PhoneRecord {
  id?: number;
  date: string;
  duration: number; // 分钟
  createdAt: number;
}

export interface LiteratureItem {
  id?: number;
  date: string;
  title: string;
  journal?: string;
  excerpt?: string;
  cnSummary?: string;
  findings?: string;
  linkHint?: string;
  vocab?: { term: string; meaning: string }[];
  createdAt: number;
}

export interface ExperimentRecord {
  id?: number;
  date: string;
  category?: "实验记录" | "注意事项" | "小tips"; // 旧记录默认按实验记录展示
  name?: string; // 旧版：实验名称；新版可留空
  type?: string; // 旧版：实验类型；新版可留空
  steps?: string;
  result?: string;
  improvement?: string;
  note?: string; // 新版：单一自由文本框（名称/步骤/结果/思路均可写入）
  duration?: number;
  createdAt: number;
}

export interface GratitudeRecord {
  id?: number;
  date: string;
  items?: string[]; // 旧版：多条独立输入；新版统一使用 content
  reflection?: string;
  content?: string; // 新版：单文本框自由书写（含换行）
  createdAt: number;
}

export interface SparkRecord {
  id?: number;
  date: string; // YYYY-MM-DD
  text: string;
  createdAt: number;
}

export interface RecentBookRecord {
  id?: number;
  title: string;
  note?: string;
  status: "reading" | "finished";
  createdAt: number;
  updatedAt: number;
}

export interface WeightRecord {
  id?: number;
  date: string; // YYYY-MM-DD
  value: number; // 体重 kg
  note?: string;
  createdAt: number;
}

export interface BowelRecord {
  id?: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
}

export interface FavoriteRecord {
  id?: number;
  type: "book" | "english" | "paper";
  key: string; // 去重稳定键，如 book:<书名>
  title: string; // 书名 / 英文标题 / 文献标题
  author?: string; // 作者 / 期刊
  excerpt?: string; // 书摘段落 / 英文原文 / 文献摘要
  zh?: string; // 英文中文翻译
  date: string; // 收藏时的日期 YYYY-MM-DD
  createdAt: number;
}

export interface GrowthReport {
  id?: number;
  period: string; // week-2026-31 | month-2026-08
  type: "week" | "month";
  data: Record<string, unknown>;
  createdAt: number;
}

export interface AppSettings {
  id?: number;
  key: string;
  value: unknown;
}

export interface AccountRecord {
  id?: number;
  date: string; // YYYY-MM-DD 发生日期
  type: "expense" | "income"; // 支出 / 收入
  amount: number; // 本次金额（正数）
  note?: string; // 原始输入文本（如「午餐5 晚餐10」）
  category?: string; // 可选分类；旧记录保持未分类
  /** 专项资金仅保留记录，不计入收入、支出、结余和余额；旧记录缺省为 false。 */
  isSpecial?: boolean;
  createdAt: number;
}

export interface TodoRecord {
  id?: number;
  date: string; // YYYY-MM-DD 所属日期
  text: string; // 待办内容
  done: boolean; // 是否完成
  order: number; // 显示排序序号
  createdAt: number;
}

export type LeavesSourceType =
  | "reading"
  | "reading_reversal"
  | "exercise"
  | "experiment"
  | "research"
  | "food_unplanned"
  | "food_unplanned_reversal"
  | "manual_deduction"
  | "manual_undo";

export interface LeavesEntry {
  id?: number;
  occurredAt: number;
  date: string;
  sourceType: LeavesSourceType;
  sourceId?: string;
  /** 自动奖励与撤销的稳定唯一键，用于从数据库层阻止重复结算。 */
  sourceKey: string;
  description: string;
  amount: number;
  mode: "automatic" | "manual";
  reversalOf?: number;
}

export type MainlineCategory =
  | "小论文"
  | "数据"
  | "求职"
  | "其他"
  | "论文"
  | "投稿"
  | "修稿"
  | "实验"
  | "申博"
  | "写作"
  | "杂事"
  | "休息"
  /** 仅为兼容旧记录；新建主线不再提供此选项。 */
  | "空白";

export interface DailyMainRecord {
  id?: number;
  date: string;
  category: MainlineCategory;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MilestoneRecord {
  id?: number;
  date: string;
  title: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FoodRecord extends FoodRecordData {
  id?: number;
}

export interface TimeThread {
  id?: number;
  name: string;
  order: number;
  createdAt: number;
}

export interface TimeCell {
  id?: number;
  threadId: number;
  date: string; // YYYY-MM-DD
  hour: number; // 8..22 整点
  half: 0 | 1; // 0 上半 / 1 下半
  content: string;
  createdAt: number;
}

export interface TimeMerge {
  id?: number;
  threadId: number;
  date: string;
  startHour: number; // 合并起始整点
  endHour: number; // 合并结束整点（含）
  top: string; // 合并后上半内容
  bottom: string; // 合并后下半内容
  createdAt: number;
}

export type TimeBlockKind = "sleep" | "reading" | "meal" | "entertainment" | "other";

export interface TimeBlockRecord {
  id?: number;
  date: string;
  startMinute: number;
  endMinute: number;
  kind: TimeBlockKind;
  label: string;
  createdAt: number;
}

/** 只记录生理期开始日，不记录持续天数或其他健康信息。 */
export interface PeriodRecord {
  id?: number;
  date: string;
  createdAt: number;
}

export class XiaoShuDB extends Dexie {
  dailyTasks!: Table<DailyTask, number>;
  exercise!: Table<ExerciseRecord, number>;
  reading!: Table<ReadingRecord, number>;
  english!: Table<EnglishRecord, number>;
  research!: Table<ResearchRecord, number>;
  literature!: Table<LiteratureItem, number>;
  experiment!: Table<ExperimentRecord, number>;
  gratitude!: Table<GratitudeRecord, number>;
  spark!: Table<SparkRecord, number>;
  weight!: Table<WeightRecord, number>;
  bowel!: Table<BowelRecord, number>;
  growth!: Table<GrowthReport, number>;
  settings!: Table<AppSettings, number>;
  favorite!: Table<FavoriteRecord, number>;
  account!: Table<AccountRecord, number>;
  timeThread!: Table<TimeThread, number>;
  timeCell!: Table<TimeCell, number>;
  timeMerge!: Table<TimeMerge, number>;
  timeBlocks!: Table<TimeBlockRecord, number>;
  period!: Table<PeriodRecord, number>;
  todo!: Table<TodoRecord, number>;
  leaves!: Table<LeavesEntry, number>;
  dailyMain!: Table<DailyMainRecord, number>;
  milestones!: Table<MilestoneRecord, number>;
  foodRecords!: Table<FoodRecord, number>;
  recentBooks!: Table<RecentBookRecord, number>;
  phone!: Table<PhoneRecord, number>;

  constructor() {
    super("xiaoshu-growth-os");
    this.version(1).stores({
      dailyTasks: "++id, date, key",
      exercise: "++id, date",
      reading: "++id, date",
      english: "++id, date",
      research: "++id, date",
      literature: "++id, date",
      experiment: "++id, date",
      gratitude: "++id, date",
      growth: "++id, period",
      settings: "++id, key",
    });
    this.version(2).stores({
      dailyTasks: "++id, date, key",
      exercise: "++id, date",
      reading: "++id, date",
      english: "++id, date",
      research: "++id, date",
      literature: "++id, date",
      experiment: "++id, date",
      gratitude: "++id, date",
      growth: "++id, period",
      settings: "++id, key",
      spark: "++id, date",
    });
    this.version(3).stores({
      weight: "++id, date",
      bowel: "++id, date",
    });
    this.version(4).stores({
      favorite: "++id, type, key",
    });
    this.version(5).stores({
      favorite: "++id, type, key",
    });
    this.version(6).stores({
      account: "++id, date, type",
    });
    this.version(7).stores({
      timeThread: "++id, threadId, date, order",
      timeCell: "++id, threadId, date, hour",
      timeMerge: "++id, threadId, date",
    });
    this.version(8).stores({
      todo: "++id, date, done",
    });
    this.version(9).stores({
      leaves: "++id, occurredAt, date, sourceType, sourceId, &sourceKey",
    });
    this.version(10).stores({
      dailyMain: "++id, &date, category, updatedAt",
      milestones: "++id, date, createdAt",
    });
    this.version(11).stores({
      foodRecords: "++id, date, createdAt",
    });
    this.version(12).stores({
      recentBooks: "++id, status, updatedAt",
    });
    this.version(13).stores({
      phone: "++id, date, createdAt",
    });
    this.version(14).stores({
      timeBlocks: "++id, date, createdAt",
    });
    this.version(15).stores({
      period: "++id, &date, createdAt",
    });
  }
}

export const db = new XiaoShuDB();

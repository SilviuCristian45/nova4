import "reflect-metadata";
import { DataSource, type DataSourceOptions } from "typeorm";
import {
  CardioSessionEntity,
  CoachClientNoteEntity,
  CoachProfileEntity,
  DailyCheckinEntity,
  DailyStepsEntity,
  DailyWeightEntity,
  EnrollmentEntity,
  FoodEntity,
  GoogleDriveBackupEntity,
  GymAuditLogEntity,
  GymCheckinEntity,
  GymEntity,
  GymMemberEntity,
  GymMembershipPlanEntity,
  GymPaymentEntity,
  GymStaffEntity,
  GymSubscriptionEntity,
  MealEntity,
  MealItemEntity,
  MealPlanDayEntity,
  MealPlanEntity,
  MealPlanItemEntity,
  MealPlanMealEntity,
  MealTemplateEntity,
  NotificationEntity,
  OfflineSyncReceiptEntity,
  SyncChangeEntity,
  ProfileEntity,
  ProgramEntity,
  ProgramWorkoutCardioEntity,
  ProgramWorkoutEntity,
  ProgramWorkoutExerciseEntity,
  ProgressPhotoEntity,
  RefreshTokenEntity,
  UserEntity,
  UserTargetEntity,
  WeeklyCheckinEntity,
  WorkoutDraftEntity,
  WorkoutEntity,
  WorkoutFeedbackEntity,
  WorkoutSetEntity,
} from "./entities";
import { InitialSchema1764000000000 } from "./migrations/1764000000000-InitialSchema";
import { AddUserDisabledAt1765000000000 } from "./migrations/1765000000000-AddUserDisabledAt";
import { AddGymManagement1766000000000 } from "./migrations/1766000000000-AddGymManagement";
import { AddSyncChanges1767000000000 } from "./migrations/1767000000000-AddSyncChanges";
import { AddStage2SyncChanges1768000000000 } from "./migrations/1768000000000-AddStage2SyncChanges";

export const DATABASE_ENTITIES = [
  UserEntity,
  RefreshTokenEntity,
  ProfileEntity,
  CoachProfileEntity,
  EnrollmentEntity,
  WorkoutEntity,
  WorkoutSetEntity,
  CardioSessionEntity,
  WorkoutDraftEntity,
  DailyStepsEntity,
  DailyWeightEntity,
  DailyCheckinEntity,
  FoodEntity,
  MealEntity,
  MealItemEntity,
  MealTemplateEntity,
  UserTargetEntity,
  ProgressPhotoEntity,
  OfflineSyncReceiptEntity,
  SyncChangeEntity,
  NotificationEntity,
  ProgramEntity,
  ProgramWorkoutEntity,
  ProgramWorkoutExerciseEntity,
  ProgramWorkoutCardioEntity,
  CoachClientNoteEntity,
  WorkoutFeedbackEntity,
  WeeklyCheckinEntity,
  MealPlanEntity,
  MealPlanDayEntity,
  MealPlanMealEntity,
  MealPlanItemEntity,
  GoogleDriveBackupEntity,
  GymEntity,
  GymStaffEntity,
  GymMembershipPlanEntity,
  GymMemberEntity,
  GymSubscriptionEntity,
  GymPaymentEntity,
  GymCheckinEntity,
  GymAuditLogEntity,
];

export const DATABASE_MIGRATIONS = [
  InitialSchema1764000000000,
  AddUserDisabledAt1765000000000,
  AddGymManagement1766000000000,
  AddSyncChanges1767000000000,
  AddStage2SyncChanges1768000000000,
];

export function buildDataSourceOptions(databaseUrl?: string): DataSourceOptions {
  const url =
    databaseUrl ??
    process.env.DATABASE_URL ??
    "postgres://postgres:postgres@localhost:5432/replog";

  const poolMax = Number(process.env.DB_POOL_MAX);
  const poolIdleMs = Number(process.env.DB_POOL_IDLE_MS);
  const extra: Record<string, number> = {};
  if (Number.isInteger(poolMax) && poolMax > 0) {
    extra.max = poolMax;
  }
  if (Number.isInteger(poolIdleMs) && poolIdleMs > 0) {
    extra.idleTimeoutMillis = poolIdleMs;
  }

  return {
    type: "postgres",
    url,
    entities: DATABASE_ENTITIES,
    migrations: DATABASE_MIGRATIONS,
    migrationsRun: process.env.TYPEORM_MIGRATIONS_RUN !== "false",
    synchronize: false,
    logging: process.env.TYPEORM_LOGGING === "true",
    ...(Object.keys(extra).length > 0 ? { extra } : {}),
  };
}

export const AppDataSource = new DataSource(buildDataSourceOptions());

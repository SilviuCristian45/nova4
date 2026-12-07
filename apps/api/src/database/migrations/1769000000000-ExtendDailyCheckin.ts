import type { MigrationInterface, QueryRunner } from "typeorm";

export class ExtendDailyCheckin1769000000000 implements MigrationInterface {
  name = "ExtendDailyCheckin1769000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE public.daily_checkin
        ADD COLUMN IF NOT EXISTS water_liters numeric(4,2) CHECK (water_liters IS NULL OR (water_liters >= 0 AND water_liters <= 25)),
        ADD COLUMN IF NOT EXISTS fatigue smallint CHECK (fatigue IS NULL OR fatigue BETWEEN 1 AND 10),
        ADD COLUMN IF NOT EXISTS soreness smallint CHECK (soreness IS NULL OR soreness BETWEEN 1 AND 10),
        ADD COLUMN IF NOT EXISTS stress smallint CHECK (stress IS NULL OR stress BETWEEN 1 AND 10);
    `);

    await queryRunner.query(`
      ALTER TABLE public.daily_checkin DROP CONSTRAINT IF EXISTS daily_checkin_check;
      ALTER TABLE public.daily_checkin DROP CONSTRAINT IF EXISTS daily_checkin_non_empty_check;
      ALTER TABLE public.daily_checkin
        ADD CONSTRAINT daily_checkin_non_empty_check CHECK (
          energy IS NOT NULL
          OR satiety IS NOT NULL
          OR sleep IS NOT NULL
          OR water_liters IS NOT NULL
          OR fatigue IS NOT NULL
          OR soreness IS NOT NULL
          OR stress IS NOT NULL
          OR note IS NOT NULL
        );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE public.daily_checkin DROP CONSTRAINT IF EXISTS daily_checkin_non_empty_check;
      ALTER TABLE public.daily_checkin
        DROP COLUMN IF EXISTS stress,
        DROP COLUMN IF EXISTS soreness,
        DROP COLUMN IF EXISTS fatigue,
        DROP COLUMN IF EXISTS water_liters;
      DELETE FROM public.daily_checkin
        WHERE energy IS NULL AND satiety IS NULL AND sleep IS NULL AND note IS NULL;
      ALTER TABLE public.daily_checkin
        ADD CONSTRAINT daily_checkin_check CHECK (
          energy IS NOT NULL OR satiety IS NOT NULL OR sleep IS NOT NULL OR note IS NOT NULL
        );
    `);
  }
}

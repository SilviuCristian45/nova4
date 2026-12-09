import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddWorkoutSetSuperset1770000000000 implements MigrationInterface {
  name = "AddWorkoutSetSuperset1770000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE public.workout_sets
        ADD COLUMN IF NOT EXISTS superset_group text CHECK (superset_group IS NULL OR (length(superset_group) >= 1 AND length(superset_group) <= 16)),
        ADD COLUMN IF NOT EXISTS superset_order smallint CHECK (superset_order IS NULL OR superset_order BETWEEN 1 AND 10);
    `);

    await queryRunner.query(`
      ALTER TABLE public.workout_sets DROP CONSTRAINT IF EXISTS workout_sets_superset_pair_check;
      ALTER TABLE public.workout_sets
        ADD CONSTRAINT workout_sets_superset_pair_check CHECK (
          (superset_group IS NULL AND superset_order IS NULL)
          OR (superset_group IS NOT NULL AND superset_order IS NOT NULL)
        );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE public.workout_sets DROP CONSTRAINT IF EXISTS workout_sets_superset_pair_check;
      ALTER TABLE public.workout_sets
        DROP COLUMN IF EXISTS superset_order,
        DROP COLUMN IF EXISTS superset_group;
    `);
  }
}

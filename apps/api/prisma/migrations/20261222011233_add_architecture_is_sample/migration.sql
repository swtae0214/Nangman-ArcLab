-- AlterTable
ALTER TABLE "architectures" ADD COLUMN     "is_sample" BOOLEAN NOT NULL DEFAULT false;

-- 이전엔 "샘플 " 이름 접두사로만 샘플 여부를 판단했었다(사용자가 직접 그 접두사로 이름 지으면
-- 오판하는 버그가 있었다) — 이 컬럼이 새 기준이 됐으니, 이름 접두사를 기준으로 기존 데이터를
-- 한 번만 이 컬럼으로 옮겨 둔다. 이후로는 이 컬럼만 기준으로 쓴다.
UPDATE "architectures" SET "is_sample" = true WHERE "name" LIKE '샘플 %';

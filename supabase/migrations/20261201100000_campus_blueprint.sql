-- ════════════════════════════════════════════════════════════════════════════
-- Campus Competition — PM blueprint alignment (30 Nov 2026)
--
-- 1. Quests count towards the blueprint's five criteria: skills, applied,
--    evidence, teamwork, showcase (older 'quality' / 'reflection' stay valid).
-- 2. mandatory: quests that must pass for a stage to pass (each Sunday Show).
-- 3. lesson: the weekly micro-lesson shown before a quest.
--
-- Safe to run more than once.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.competition_missions
  ADD COLUMN IF NOT EXISTS mandatory boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS lesson    jsonb;

-- Existing Sunday Shows are mandatory.
UPDATE public.competition_missions
SET mandatory = true
WHERE verification = 'activity' AND day = 7 AND kind = 'boss' AND mandatory = false;

-- Widen the world-mission check to the new criteria names.
ALTER TABLE public.competition_missions DROP CONSTRAINT IF EXISTS competition_missions_world_chk;
ALTER TABLE public.competition_missions ADD CONSTRAINT competition_missions_world_chk CHECK (
  verification <> 'activity' OR (
    pathway IS NOT NULL AND week IS NOT NULL AND day IS NOT NULL AND stage IS NOT NULL
    AND kind IS NOT NULL AND bucket IS NOT NULL
    AND pathway IN ('career', 'enterprise')
    AND week BETWEEN 1 AND 52 AND day BETWEEN 1 AND 7 AND stage >= 1
    AND kind IN ('quiz','sort','scenario','board','canvas','evidence','video','reflection','team','live_event','boss')
    AND bucket IN ('skills','applied','evidence','teamwork','showcase','quality','reflection')
    AND review_mode IN ('auto','ai','human')
    AND tokens >= 0 AND tokens <= 1000
    AND max_attempts BETWEEN 1 AND 10
    AND (lesson IS NULL OR jsonb_typeof(lesson) = 'object')
  )
);

import { CRITERIA, CRITERIA_WEIGHTS, DEFAULT_PASS_MARK, criterionOf, type AttemptStatus, type Criterion, type MissionKind, type Pathway, type ScoreBucket, type StageScore } from './types'

/*
 * Stage scoring (separate from XP). Per mission:
 *  - auto-graded kinds (quiz/sort/scenario): the FIRST attempt counts, so
 *    retries help you learn and earn XP but can't farm the score;
 *  - reviewed kinds: the best reviewed score (revising after feedback is
 *    part of the "reflection & improvement" the rubric rewards).
 * Students see 0–3 STARS per quest (see starsFor). Judging uses the PM
 * blueprint's weighted score (30 Nov 2026): each quest counts towards one
 * criterion (skills, applied work, real-world evidence, teamwork, showcase),
 * each criterion is the average of the stage's quests in it (missing = 0),
 * and the pathway's weights (Career 25/30/20/10/15, Enterprise
 * 20/30/25/10/15) are renormalised over the criteria present in the stage.
 *
 * A stage is PASSED (certificate) when the weighted score >= 60 AND every
 * mandatory quest (each weekly Show, incl. the stage finale) is passed.
 */

const AUTO_KINDS: MissionKind[] = ['quiz', 'sort', 'scenario']

export interface ScoredMission { id: string; stage: number; kind: MissionKind; bucket: ScoreBucket; week: number; day?: number; pathway?: Pathway; mandatory?: boolean }
export interface ScoredAttempt { mission_id: string; attempt_no: number; status: AttemptStatus; score: number | null }

/** Stars for one quest score: 85+ = 3, 70+ = 2, 50+ = 1, otherwise 0. */
export function starsFor(score: number | null): number
{
    if (score === null || !Number.isFinite(score)) return 0
    return score >= 85 ? 3 : score >= 70 ? 2 : score >= 50 ? 1 : 0
}

export function missionScore(m: ScoredMission, attempts: ScoredAttempt[]): number | null
{
    const mine = attempts.filter((a) => a.mission_id === m.id && a.score !== null)
    if (mine.length === 0) return null
    if (AUTO_KINDS.includes(m.kind)) return Number(mine.sort((a, b) => a.attempt_no - b.attempt_no)[0].score)
    return Math.max(...mine.filter((a) => a.status !== 'in_review').map((a) => Number(a.score)), 0)
}

export function stageScores(missions: ScoredMission[], attempts: ScoredAttempt[], passMark = DEFAULT_PASS_MARK, teamwork?: Map<number, number>): StageScore[]
{
    const stages = [...new Set(missions.map((m) => m.stage))].sort((a, b) => a - b)
    return stages.map((stage) =>
    {
        const list = missions.filter((m) => m.stage === stage)
        const pathway: Pathway = list.find((m) => m.pathway)?.pathway ?? 'career'
        const scores = new Map(list.map((m) => [m.id, missionScore(m, attempts)]))
        const isPassed = (id: string) => attempts.some((a) => a.mission_id === id && a.status === 'passed')

        // Blueprint criteria: average of the stage's quests in each (missing = 0); teamwork can come from peer reviews.
        const criteria = Object.fromEntries(CRITERIA.map((c) => [c, null])) as Record<Criterion, number | null>
        for (const c of CRITERIA)
        {
            const inC = list.filter((m) => criterionOf(m.bucket) === c)
            if (inC.length) criteria[c] = Math.round(inC.reduce((sum, m) => sum + (scores.get(m.id) ?? 0), 0) / inC.length)
        }
        const peer = teamwork?.get(stage)
        if (peer !== undefined) criteria.teamwork = criteria.teamwork === null ? Math.round(peer) : Math.round((criteria.teamwork + peer) / 2)
        let wSum = 0, wTotal = 0
        for (const c of CRITERIA) if (criteria[c] !== null) { wSum += CRITERIA_WEIGHTS[pathway][c]; wTotal += criteria[c]! * CRITERIA_WEIGHTS[pathway][c] }
        const weighted = wSum ? Math.round(wTotal / wSum) : 0

        // Deprecated 5-bucket view (old clients).
        const buckets = { evidence: 0, quality: 0, reflection: 0, teamwork: 0, showcase: 0 }
        for (const b of Object.keys(buckets) as (keyof typeof buckets)[])
        {
            const inB = list.filter((m) => (b === 'quality' ? criterionOf(m.bucket) === 'skills' : b === 'reflection' ? criterionOf(m.bucket) === 'applied' : m.bucket === b))
            if (inB.length) buckets[b] = Math.round(inB.reduce((sum, m) => sum + (scores.get(m.id) ?? 0), 0) / inB.length)
        }

        let done = 0, stars = 0
        for (const m of list)
        {
            if (isPassed(m.id)) done++
            stars += starsFor(scores.get(m.id) ?? null)
        }
        const mandatory = list.filter(isMandatory)
        const mandatoryDone = mandatory.filter((m) => isPassed(m.id)).length
        const maxStars = list.length * 3
        const finale = stageFinale(list)
        const finalePassed = finale ? isPassed(finale.id) : false
        return {
            stage, buckets, criteria, weighted, mandatoryDone, mandatoryTotal: mandatory.length,
            total: weighted, stars, maxStars, starsToPass: Math.ceil((maxStars * passMark) / 100),
            passMark, passed: weighted >= passMark && mandatoryDone === mandatory.length && finalePassed,
            finalePassed, missionsDone: done, missionsTotal: list.length,
        }
    })
}

/** Mandatory for the stage pass: flagged, or (older rows) the Sunday Show. */
export const isMandatory = (m: ScoredMission) => m.mandatory ?? (m.day === 7 || m.kind === 'boss')

/** The stage's closing challenge: its last boss mission (Week 4 showcase for Stage 1). */
export function stageFinale<M extends ScoredMission>(stageMissions: M[]): M | null
{
    const bosses = stageMissions.filter((m) => m.kind === 'boss').sort((a, b) => b.week - a.week)
    return bosses[0] ?? null
}

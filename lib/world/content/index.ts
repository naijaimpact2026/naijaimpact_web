import { CAREER_STAGE1 } from './campus-career'
import { CAREER_STAGE2 } from './campus-career-s2'
import { ENTERPRISE_STAGE1 } from './campus-enterprise'
import { ENTERPRISE_STAGE2 } from './campus-enterprise-s2'
import type { SeedMission } from './types'

/** All authored content per competition slug. */
export const WORLD_CONTENT: Record<string, SeedMission[]> = {
    campus: [...CAREER_STAGE1, ...CAREER_STAGE2, ...ENTERPRISE_STAGE1, ...ENTERPRISE_STAGE2],
}

export type { SeedMission }

'use server'

import { getCurrentUser } from '@/lib/supabase/auth'
import * as classic from '@/lib/competitions/service'
import type { AvatarConfig } from '@/lib/competitions/config'

/*
 * Web server actions for simple competitions. Thin wrappers: every check
 * lives in lib/competitions/service.ts, which the mobile REST API calls too.
 */

type ActionResult<T = object> = classic.ActionResult<T>
const unauthorized = { ok: false as const, error: 'Please sign in again.' }

async function me()
{
    const { profile } = await getCurrentUser()
    return profile
}

export async function joinCompetition(input: { competitionId: string; state?: string | null; category?: string | null; avatar?: AvatarConfig }): Promise<ActionResult>
{
    const p = await me(); if (!p) return unauthorized
    return classic.joinCompetition(p, input)
}

export async function updateParticipant(input: { competitionId: string; state?: string | null; category?: string | null; avatar?: AvatarConfig }): Promise<ActionResult>
{
    const p = await me(); if (!p) return unauthorized
    return classic.updateParticipant(p, input)
}

export async function claimMission(missionId: string): Promise<ActionResult<{ xp: number }>>
{
    const p = await me(); if (!p) return unauthorized
    return classic.claimMission(p, missionId)
}

export async function checkInMission(missionId: string): Promise<ActionResult<{ xp: number }>>
{
    const p = await me(); if (!p) return unauthorized
    return classic.checkInMission(p, missionId)
}

export async function createProofUpload(input: { missionId: string; contentType: string; sizeBytes: number }): Promise<ActionResult<{ uploadUrl: string; key: string }>>
{
    const p = await me(); if (!p) return unauthorized
    return classic.createProofUpload(p, input)
}

export async function submitProof(input: { missionId: string; key?: string | null; link?: string | null; note?: string | null }): Promise<ActionResult>
{
    const p = await me(); if (!p) return unauthorized
    return classic.submitProof(p, input)
}

export async function getProofUrl(submissionId: string): Promise<ActionResult<{ url: string }>>
{
    const p = await me(); if (!p) return unauthorized
    return classic.getProofUrl(p, submissionId)
}

export async function reviewSubmission(input: { submissionId: string; approve: boolean; note?: string | null }): Promise<ActionResult<{ xp: number }>>
{
    const p = await me(); if (!p) return unauthorized
    return classic.reviewSubmission(p, input)
}

/*
 * Blueprint columns on competition_missions (mandatory, lesson) arrive with
 * migration 20261201100000_campus_blueprint.sql. Until it runs, reads fall
 * back to the older column list so nothing breaks in between.
 */

type Res<R> = { data: R | null; error: { code?: string; message?: string } | null }

let hasBlueprintCols = true

export const isUndefinedColumn = (e: { code?: string; message?: string } | null) =>
    Boolean(e && (e.code === '42703' || /column .* does not exist/i.test(e.message ?? '')))

/** Runs a select with `mandatory, lesson` added; retries without them if the migration hasn't run. */
export async function selectWithBlueprint<R>(base: string, run: (cols: string) => PromiseLike<Res<R>>): Promise<Res<R>>
{
    if (hasBlueprintCols)
    {
        const r = await run(`${base}, mandatory, lesson`)
        if (!isUndefinedColumn(r.error)) return r
        hasBlueprintCols = false
    }
    return run(base)
}

/** Drops the blueprint fields from a write when the columns don't exist yet. */
export const blueprintWrite = <T extends Record<string, unknown>>(row: T): T =>
{
    if (hasBlueprintCols) return row
    const { mandatory: _m, lesson: _l, ...rest } = row as T & { mandatory?: unknown; lesson?: unknown }
    return rest as T
}

let probed: Promise<boolean> | null = null
/** Column list for admin reads: adds `mandatory, lesson` once the migration has run (checked once per server). */
export async function blueprintColumns(base: string): Promise<string>
{
    if (!hasBlueprintCols) return base
    probed ??= (async () =>
    {
        const { createServiceClient } = await import('@/lib/supabase/service')
        const { error } = await createServiceClient().from('competition_missions').select('mandatory, lesson').limit(1)
        if (isUndefinedColumn(error)) hasBlueprintCols = false
        return hasBlueprintCols
    })()
    return (await probed) ? `${base}, mandatory, lesson` : base
}

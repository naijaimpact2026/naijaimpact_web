/**
 * Video titles that are really file names ("copy_E57B5BF5-…", "IMG_1626",
 * "WhatsApp Video 2026-11-18 at 07.01.51") look broken on cards. We never
 * pre-fill these on upload, refuse them on save, and show a readable title in
 * their place for older uploads. The stored title is left untouched.
 */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

const AUTO_TITLE_PATTERNS: RegExp[] = [
    // UUIDs, optionally "copy_"/"copy of" prefixed or with a trailing counter: copy_E57B5BF5-D205-…
    new RegExp(`^(copy[ _-]?(of[ _-]?)?)?${UUID}([ _-]?\\(?\\d+\\)?)?$`, 'i'),
    // Bare hex blobs / hashes
    /^[0-9a-f]{16,}$/i,
    // Camera / phone names: IMG_1626, VID_20261118_070151, PXL_…, MOV_0012, DSC01234, DJI_0001, GOPR0012
    /^(img|vid|pxl|mov|mvi|dsc|dscn|dji|gopr|gh\d|trim)[ _-]?[\w.-]*\d[\w.-]*$/i,
    // App exports: WhatsApp Video 2026-11-18 at 07.01.51, Screen Recording 2026-…, RPReplay_Final…
    /^whatsapp (video|image)(?![a-z])/i,
    /^(screen ?recording|screenrecorder|screen_recording|rpreplay)(?![a-z])/i,
    // App-named exports only when followed by digits: "Snapchat-123456", "InShot_20261118_070151"
    /^(snapchat|telegram|instagram|tiktok|capcut|inshot)[ _-]?(video|vid)?[ _-]?\d/i,
    // Pure date/time stamps: 20261118_070151, 2026-11-18 07.01.51, video_2026…
    /^(video|vid|record(ing)?)?[ _-]?\d{4}[-_.]?\d{2}[-_.]?\d{2}([ _T-]+(at )?\d{1,2}[.:_-]?\d{2}([.:_-]?\d{2})?)?([ _-]?\(?\d+\)?)?$/i,
    // Placeholders: video, video1, untitled, new video, movie
    /^(untitled|video|new video|movie|clip|my video)[ _-]?\d*$/i,
]

export function isAutoTitle(title: string | null | undefined): boolean
{
    const t = (title ?? '').trim().replace(/\.(mp4|mov|m4v|webm|avi|mkv|3gp)$/i, '')
    if (!t) return true
    return AUTO_TITLE_PATTERNS.some((re) => re.test(t))
}

/** "[Entertainment] text" → "Entertainment" */
export function categoryFromDescription(description: string | null | undefined): string | null
{
    const m = (description ?? '').match(/^\s*\[([^\]]{1,30})\]/)
    return m ? m[1].trim() : null
}

/** A readable title for display; unchanged when the stored title is already a real one. */
export function cleanVideoTitle(
    title: string | null | undefined,
    description?: string | null,
    ownerName?: string | null,
): string
{
    if (!isAutoTitle(title)) return (title ?? '').trim()
    const category = categoryFromDescription(description)
    const name = ownerName?.trim()
    if (category && name) return `${category} video by ${name}`
    if (name) return `Video by ${name}`
    if (category) return `${category} video`
    return 'Untitled video'
}

/** Categories shown on upload/edit; stored as a "[Category] " prefix on the description. */
export const VIDEO_CATEGORIES = [
    'Entertainment',
    'Music',
    'Education',
    'Sports',
    'Faith',
    'News',
    'Lifestyle',
    'Business',
] as const

/** "[Entertainment] Test video" → { category: 'Entertainment', text: 'Test video' } */
export function splitDescription(description: string | null | undefined): { category: string | null; text: string }
{
    const d = description ?? ''
    const category = categoryFromDescription(d)
    return { category, text: category ? d.replace(/^\s*\[[^\]]*\]\s*/, '') : d.trim() }
}

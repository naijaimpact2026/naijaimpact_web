import { BookOpen, ChevronDown, PlayCircle } from 'lucide-react'
import type { MissionLesson } from '@/lib/world/types'

/** The week's micro-lesson: short paragraphs, "- " lines become bullets, optional video link. */
export default function LessonCard({ lesson, open, color }: { lesson: MissionLesson; open: boolean; color: string })
{
    const blocks = lesson.body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
    return (
        <details className="group rounded-2xl border-2 bg-card px-4 py-3" style={{ borderColor: `${color}55` }} open={open}>
            <summary className="flex cursor-pointer list-none items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: color }}><BookOpen className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-extrabold uppercase tracking-wide" style={{ color }}>Learn first · {lesson.minutes} min</span>
                    <span className="block truncate text-sm font-bold text-foreground">{lesson.title}</span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-foreground/90">
                {blocks.map((b, i) =>
                {
                    const lines = b.split('\n')
                    return lines.every((l) => l.trim().startsWith('- '))
                        ? <ul key={i} className="list-disc space-y-1 pl-5">{lines.map((l) => <li key={l}>{l.trim().slice(2)}</li>)}</ul>
                        : <p key={i}>{b}</p>
                })}
                {lesson.videoUrl && (
                    <a href={lesson.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline" style={{ color }}>
                        <PlayCircle className="h-4 w-4" /> Watch the short video
                    </a>
                )}
            </div>
        </details>
    )
}

'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Pencil, Trash2 } from 'lucide-react'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { toast } from '@/components/toast'
import { deleteVideo, updateVideoDetails } from '@/lib/actions/modushive'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { VIDEO_CATEGORIES, isAutoTitle, splitDescription } from '@/lib/modushive/titles'

export function DeleteVideoButton({ videoId, redirectTo }: { videoId: string; redirectTo?: string })
{
    const router = useRouter()
    const [open, setOpen] = useState(false)
    const [pending, startTransition] = useTransition()

    function handleDelete()
    {
        startTransition(async () =>
        {
            const res = await deleteVideo(videoId)
            if (!res.ok) { toast.error(res.error); return }
            toast.success('Video deleted')
            setOpen(false)
            if (redirectTo) router.push(redirectTo)
            else router.refresh()
        })
    }

    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
                <button
                    type="button"
                    disabled={pending}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                >
                    {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Delete
                </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-2xl max-w-md">
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-base font-bold text-foreground">Delete this video?</AlertDialogTitle>
                    <AlertDialogDescription className="text-sm text-muted-foreground">
                        This cannot be undone. The video and all its playback assets will be permanently removed.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2 sm:gap-0">
                    <AlertDialogCancel disabled={pending} className="rounded-full">Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        disabled={pending}
                        onClick={(e) =>
                        {
                            e.preventDefault()
                            handleDelete()
                        }}
                        className="rounded-full bg-destructive text-white hover:bg-destructive/90"
                    >
                        {pending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                        Delete
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

/** Owner/admin: change a video's title, category and description. */
export function EditVideoButton({ videoId, title, description }: { videoId: string; title: string; description: string | null })
{
    const router = useRouter()
    const initial = splitDescription(description)
    const [open, setOpen] = useState(false)
    const [pending, startTransition] = useTransition()
    const [newTitle, setNewTitle] = useState(title)
    const [category, setCategory] = useState<string | null>(initial.category)
    const [text, setText] = useState(initial.text)

    function openDialog()
    {
        const d = splitDescription(description)
        setNewTitle(isAutoTitle(title) ? '' : title)
        setCategory(d.category)
        setText(d.text)
        setOpen(true)
    }

    function handleSave(e: React.FormEvent)
    {
        e.preventDefault()
        if (isAutoTitle(newTitle))
        {
            toast.warning('Give your video a proper title, not the file name.')
            return
        }
        startTransition(async () =>
        {
            const res = await updateVideoDetails(videoId, { title: newTitle, category, description: text })
            if (!res.ok) { toast.error(res.error); return }
            toast.success('Video updated')
            setOpen(false)
            router.refresh()
        })
    }

    return (
        <>
            <button
                type="button"
                onClick={openDialog}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
            >
                <Pencil className="h-3.5 w-3.5" />
                Edit
            </button>
            <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
                <DialogContent className="rounded-2xl sm:max-w-lg">
                    <form onSubmit={handleSave} className="space-y-5">
                        <DialogHeader>
                            <DialogTitle>Edit video</DialogTitle>
                            <DialogDescription>Give your video a clear title so people know what it&apos;s about.</DialogDescription>
                        </DialogHeader>

                        <div className="space-y-2">
                            <label htmlFor="edit-video-title" className="text-sm font-medium text-foreground">Title</label>
                            <Input
                                id="edit-video-title"
                                value={newTitle}
                                onChange={(e) => setNewTitle(e.target.value)}
                                maxLength={120}
                                placeholder="What's this video about?"
                                disabled={pending}
                                required
                                autoFocus
                            />
                        </div>

                        <div className="space-y-2">
                            <p className="text-sm font-medium text-foreground">Category</p>
                            <div className="flex flex-wrap gap-2">
                                {VIDEO_CATEGORIES.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        disabled={pending}
                                        onClick={() => setCategory(category === c ? null : c)}
                                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                                            category === c
                                                ? 'bg-primary text-primary-foreground border-primary'
                                                : 'bg-card text-muted-foreground border-border hover:text-foreground'
                                        }`}
                                    >
                                        {c}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label htmlFor="edit-video-description" className="text-sm font-medium text-foreground">
                                Description <span className="text-muted-foreground font-normal">(optional)</span>
                            </label>
                            <Textarea
                                id="edit-video-description"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                maxLength={2000}
                                rows={4}
                                disabled={pending}
                            />
                        </div>

                        <DialogFooter className="gap-2 sm:gap-0">
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                disabled={pending}
                                className="rounded-full px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={pending || !newTitle.trim()}
                                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                            >
                                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                                Save
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    )
}

/**
 * Re-fetches the page every few seconds while something is still
 * processing, so the card flips to ready without a manual reload.
 */
export function ProcessingRefresher({ active, intervalMs = 8000 }: { active: boolean; intervalMs?: number })
{
    const router = useRouter()
    const [ticks, setTicks] = useState(0)

    useEffect(() =>
    {
        // Give up after ~5 min so an abandoned tab doesn't poll forever.
        if (!active || ticks > 40) return
        const t = setTimeout(() => { router.refresh(); setTicks((n) => n + 1) }, intervalMs)
        return () => clearTimeout(t)
    }, [active, ticks, intervalMs, router])

    return null
}

import { formatRelative, themeInputSchema, type CommunityThemeSummary, type ThemeInput } from '@artinu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Lightbulb, Loader2, MessagesSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { SimpleSelect } from '@/components/ui/select';
import { errorMessage } from '@/lib/api';
import { usePermissions } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { communityAdminService } from '@/services/community.service';
import { themeDates } from '@/features/community/pages/ThemesPage';

const EMPTY: ThemeInput = { title: '', description: '', coverUrl: null, startsOn: null, endsOn: null, status: 'draft' };

function ThemeDialog({ theme, open, onOpenChange }: { theme: CommunityThemeSummary | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = React.useState<ThemeInput>(EMPTY);
  const [error, setError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setForm(theme ? { title: theme.title, description: theme.description ?? '', coverUrl: theme.coverUrl, startsOn: theme.startsOn, endsOn: theme.endsOn, status: theme.status } : EMPTY);
      setError(null);
    }
  }, [open, theme]);
  const save = useMutation({
    mutationFn: async () => {
      const parsed = themeInputSchema.safeParse({ ...form, description: form.description?.trim() || null, startsOn: form.startsOn || null, endsOn: form.endsOn || null });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Check the form');
        throw new Error(parsed.error.issues[0]?.message);
      }
      return theme ? communityAdminService.updateTheme(theme.id, parsed.data) : communityAdminService.createTheme(parsed.data);
    },
    onSuccess: () => {
      toast.success(form.status === 'published' ? 'Published - photographers have been told' : 'Saved');
      void queryClient.invalidateQueries({ queryKey: ['console', 'themes'] });
      void queryClient.invalidateQueries({ queryKey: ['community'] });
      onOpenChange(false);
    },
    onError: (failure) => toast.error(errorMessage(failure)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{theme ? 'Edit theme' : 'New theme'}</DialogTitle>
          <DialogDescription>Publishing a theme that is open today notifies every photographer.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Title" required error={error ?? undefined}>
            <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Bangalore Streets" />
          </Field>
          <Field label="Brief">
            <Textarea rows={3} value={form.description ?? ''} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Opens"><Input type="date" value={form.startsOn ?? ''} onChange={(event) => setForm((current) => ({ ...current, startsOn: event.target.value || null }))} /></Field>
            <Field label="Closes"><Input type="date" value={form.endsOn ?? ''} onChange={(event) => setForm((current) => ({ ...current, endsOn: event.target.value || null }))} /></Field>
          </div>
          <Field label="Cover image">
            <div className="flex items-center gap-3">
              {form.coverUrl && <img src={form.coverUrl} alt="" className="h-14 w-24 rounded-lg object-cover" />}
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong px-3.5 text-[0.8125rem] hover:bg-sand-soft">
                {uploading && <Loader2 className="size-4 animate-spin" />} {form.coverUrl ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    setUploading(true);
                    try {
                      const url = await communityAdminService.uploadImage(file);
                      setForm((current) => ({ ...current, coverUrl: url }));
                    } catch (failure) {
                      toast.error(errorMessage(failure));
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
              {form.coverUrl && <Button variant="ghost" size="sm" onClick={() => setForm((current) => ({ ...current, coverUrl: null }))}>Remove</Button>}
            </div>
          </Field>
          <Field label="Status">
            <SimpleSelect
              value={form.status}
              onValueChange={(value) => setForm((current) => ({ ...current, status: value as ThemeInput['status'] }))}
              options={[
                { value: 'draft', label: 'Draft - not public' },
                { value: 'published', label: 'Published' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={save.isPending || uploading} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ConsoleCommunityPage() {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<'themes' | 'comments'>(can('community.manage') ? 'themes' : 'comments');
  const [editing, setEditing] = React.useState<CommunityThemeSummary | null>(null);
  const [open, setOpen] = React.useState(false);
  const themes = useQuery({ queryKey: ['console', 'themes'], queryFn: communityAdminService.themes, enabled: can('community.manage') });
  const comments = useQuery({ queryKey: ['console', 'comments'], queryFn: communityAdminService.comments, enabled: can('community.moderate') && tab === 'comments' });
  const removeTheme = useMutation({
    mutationFn: (theme: CommunityThemeSummary) => communityAdminService.deleteTheme(theme.id),
    onSuccess: (result) => {
      toast.success(result.archived ? 'It has entries, so it was archived instead' : 'Theme deleted');
      void queryClient.invalidateQueries({ queryKey: ['console', 'themes'] });
    },
    onError: (failure) => toast.error(errorMessage(failure)),
  });
  const moderate = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'visible' | 'hidden' }) => communityAdminService.moderateComment(id, status),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['console', 'comments'] }),
    onError: (failure) => toast.error(errorMessage(failure)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={MessagesSquare}
        eyebrow="Spaces & community"
        title="Community"
        description="Weekly photography themes, and the conversation under the photographs."
        actions={tab === 'themes' && can('community.manage') && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New theme</Button>}
      />
      <div className="flex gap-1 rounded-full border border-line-soft bg-surface p-1 sm:w-fit">
        {can('community.manage') && <button onClick={() => setTab('themes')} className={cn('rounded-full px-4 py-1.5 text-sm', tab === 'themes' ? 'bg-ink text-canvas' : 'text-ink-soft')}>Themes</button>}
        {can('community.moderate') && <button onClick={() => setTab('comments')} className={cn('rounded-full px-4 py-1.5 text-sm', tab === 'comments' ? 'bg-ink text-canvas' : 'text-ink-soft')}>Comments</button>}
      </div>

      {tab === 'themes' ? (
        themes.isLoading ? <Skeleton className="h-40 rounded-2xl" /> : themes.isError ? <ErrorState error={themes.error} onRetry={() => void themes.refetch()} /> : !themes.data?.length ? (
          <EmptyState icon={<Lightbulb className="size-6" />} title="No themes yet" />
        ) : (
          <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-surface">
            {themes.data.map((theme) => (
              <li key={theme.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
                <div className="min-w-0 flex-[1_1_14rem]">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                    {theme.title}
                    <Badge variant={theme.active ? 'success' : theme.status === 'draft' ? 'warning' : 'neutral'}>{theme.active ? 'Open' : theme.status === 'draft' ? 'Draft' : theme.status === 'archived' ? 'Archived' : 'Published'}</Badge>
                  </p>
                  <p className="text-xs text-muted">{themeDates(theme)} · {theme.submissions} entries</p>
                </div>
                <div className="flex gap-1">
                  {theme.status !== 'draft' && <Button asChild variant="ghost" size="sm"><Link to={`/community/themes/${theme.slug}`} target="_blank">View</Link></Button>}
                  <Button variant="ghost" size="sm" onClick={() => { setEditing(theme); setOpen(true); }}><Pencil /> Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => window.confirm(`Remove “${theme.title}”? A theme with entries is archived instead.`) && removeTheme.mutate(theme)}><Trash2 /> Remove</Button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : comments.isLoading ? <Skeleton className="h-40 rounded-2xl" /> : comments.isError ? <ErrorState error={comments.error} onRetry={() => void comments.refetch()} /> : !comments.data?.length ? (
        <EmptyState icon={<MessagesSquare className="size-6" />} title="No comments yet" />
      ) : (
        <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-surface">
          {comments.data.map((comment) => (
            <li key={comment.id} className={cn('flex items-start gap-3 px-4 py-3', comment.status === 'hidden' && 'bg-canvas-soft')}>
              {comment.artwork && <img src={comment.artwork.thumbnailUrl} alt="" className="size-11 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink"><span className="font-medium">{comment.author.name}</span> <span className="text-ink-soft">{comment.body}</span></p>
                <p className="mt-0.5 text-xs text-subtle">
                  {formatRelative(comment.createdAt)} · on {comment.artwork ? <Link to={`/community/p/${comment.artwork.id}`} target="_blank" className="hover:text-bronze">“{comment.artwork.title}”</Link> : 'a removed photograph'}
                  {comment.status === 'hidden' && ' · hidden'}
                </p>
              </div>
              {comment.status === 'visible' ? (
                <Button variant="ghost" size="sm" onClick={() => moderate.mutate({ id: comment.id, status: 'hidden' })}><EyeOff /> Hide</Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => moderate.mutate({ id: comment.id, status: 'visible' })}><Eye /> Restore</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ThemeDialog theme={editing} open={open} onOpenChange={setOpen} />
    </div>
  );
}

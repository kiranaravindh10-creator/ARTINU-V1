import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  GripVertical,
  Image as ImageIcon,
  Images,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { DEFAULT_SLIDESHOW_SETTINGS, SLIDESHOW_LIMITS } from '@artinu/shared';
import type {
  Cafe,
  CreateCafeInput,
  CreateHeroSlideInput,
  FeaturedCollection,
  HeroSlide,
  SlideshowSettings,
  UpdateCafeInput,
} from '@artinu/shared';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/display';
import { CharCount, Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Photo } from '@/components/ui/photo';
import { SimpleSelect } from '@/components/ui/select';
import { SegmentedList, SegmentedTrigger, Tabs } from '@/components/ui/tabs';
import { errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import { catalogService } from '@/services/catalog.service';
import { SLIDESHOW_CONTENT_ID, contentService } from '@/services/content.service';
import { cn, fileToImageDataUrl, formatBytes } from '@/lib/utils';

/**
 * Console → Homepage.
 *
 * This screen is used by the manager and the IT team, not by developers, and it
 * used to ask them to type things only a developer has: an image URL that had
 * to be hosted somewhere else first, and a photographer's raw uuid. Adding one
 * carousel photograph meant finding two identifiers by hand, and there was no
 * way to see what you were about to publish.
 *
 * It now works the way the brief asks: choose a photograph from your computer,
 * add the details that matter, save, and Studio has it. Everything the
 * API already did — ordering, showing and hiding, deleting the stored file
 * along with the row — is unchanged underneath.
 */

/*
  The formats a browser will actually draw, which is the only list worth
  enforcing: everything chosen here ends up in an `<img>` in Studio.

  This mirrors EXTENSIONS in server/src/services/storage.service.ts. Both sides
  check, on purpose — the client so a refusal is a sentence next to the field
  rather than a status code, the server because the client is not a security
  boundary. If one list grows, grow the other.
*/
const IMAGE_TYPES = /^image\/(jpeg|jpg|png|webp|avif|gif)$/;

/*
  Formats people really do try, that no browser can draw. Worth naming
  individually: "that file type is not supported" sends someone back to a folder
  of .HEIC with no idea what to do, and HEIC is what every iPhone shoots by
  default. `.heic` sometimes arrives with an empty `file.type` from the OS
  picker, so the extension is checked too.
*/
const UNRENDERABLE: { test: RegExp; why: string }[] = [
  { test: /^image\/tiff$|\.tiff?$/i, why: 'TIFF cannot be displayed by any browser.' },
  { test: /photoshop|\.psd$/i, why: 'A Photoshop file cannot be displayed by a browser.' },
  { test: /^application\/pdf$|\.pdf$/i, why: 'A PDF cannot be used as an image on the site.' },
  { test: /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i, why: 'That is a camera raw file.' },
];

/*
  SVG is refused rather than merely unsupported. A browser renders it happily,
  which is the problem: an SVG is a document that can carry <script>, and these
  are served from our own origin. There is also no such thing as a photograph in
  SVG.
*/
const SVG = /^image\/svg|\.svg$/i;

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;


// ── Picking a photograph ─────────────────────────────────────────────────────

/**
 * Choose an image from this computer, upload it, hand back its URL.
 *
 * Validation mirrors the server so a 10 MB screenshot is refused here with a
 * sentence rather than there with a status code.
 */
function useImageUpload(folder: 'hero' | 'cafes' | 'featured') {
  const [uploading, setUploading] = React.useState(false);

  const upload = async (file: File): Promise<string | null> => {
    if (!IMAGE_TYPES.test(file.type)) {
      const probe = `${file.type} ${file.name}`;

      if (SVG.test(probe)) {
        toast.error('SVG files are not accepted. Choose a photograph as a JPG, PNG, WebP, AVIF or GIF.');
        return null;
      }

      const known = UNRENDERABLE.find((entry) => entry.test.test(probe));
      toast.error(
        known
          ? `${known.why} Export it as a JPG and choose that instead.`
          : `${file.name} is not an image format browsers can display. Choose a JPG, PNG, WebP, AVIF or GIF.`,
      );
      return null;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(`${file.name} is ${formatBytes(file.size)} - the limit is 25 MB.`);
      return null;
    }

    setUploading(true);
    try {
      const imageBase64 = await fileToImageDataUrl(file);
      const { url } = await contentService.uploadImage({
        imageBase64,
        folder,
        fileName: file.name,
      });
      return url;
    } catch (error) {
      toast.error(errorMessage(error));
      return null;
    } finally {
      setUploading(false);
    }
  };

  return { upload, uploading };
}

/** The large "choose a photograph" tile used inside the add/edit dialogs. */
function ImageField({
  value,
  onChange,
  folder,
  label = 'Photograph',
  hint = 'JPG, PNG, WebP, AVIF or GIF, up to 25 MB. Landscape works best, and at least 800px on the short edge.',
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  folder: 'hero' | 'cafes' | 'featured';
  label?: string;
  hint?: string;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { upload, uploading } = useImageUpload(folder);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const url = await upload(file);
    if (url) onChange(url);
  };

  return (
    <Field label={label} hint={value ? undefined : hint}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif,.heic,.heif"
        className="sr-only"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {value ? (
        <div className="space-y-2">
          <Photo src={value} alt="" ratio="aspect-[16/9]" className="rounded-md photo-edge" />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              <Upload /> Choose a different one
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              <X /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-sand-soft text-muted transition-colors hover:border-bronze hover:text-ink disabled:cursor-wait"
        >
          {uploading ? (
            <>
              <Loader2 className="size-6 animate-spin" aria-hidden />
              <span className="text-sm">Uploading…</span>
            </>
          ) : (
            <>
              <ImageIcon className="size-6" aria-hidden />
              <span className="text-sm font-medium">Choose a photograph</span>
              <span className="text-xs">from this computer</span>
            </>
          )}
        </button>
      )}
    </Field>
  );
}

// ── Small shared pieces ──────────────────────────────────────────────────────

export function SortableRows<T extends { id: string }>({
  items,
  onReorder,
  children,
}: {
  items: T[];
  onReorder: (items: T[]) => void;
  children: (item: T, handle: React.ReactNode) => React.ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const from = items.findIndex((item) => item.id === active.id);
        const to = items.findIndex((item) => item.id === over.id);
        if (from < 0 || to < 0) return;
        onReorder(arrayMove(items, from, to));
      }}
    >
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-3">
          {items.map((item) => (
            <SortableRow key={item.id} item={item}>
              {children}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

/**
 * One row.
 *
 * The drag listeners are on the handle rather than the whole row: with them on
 * the row, every switch and button inside it had to fight the drag sensor for
 * the pointer.
 */
function SortableRow<T extends { id: string }>({
  item,
  children,
}: {
  item: T;
  children: (item: T, handle: React.ReactNode) => React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label="Drag to reorder"
      className="cursor-grab text-subtle transition-colors hover:text-ink active:cursor-grabbing"
    >
      <GripVertical className="size-5" />
    </button>
  );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex flex-wrap items-center gap-4 rounded-lg border border-line bg-surface p-3 sm:flex-nowrap',
        isDragging && 'opacity-60 shadow-lifted',
      )}
    >
      {children(item, handle)}
    </li>
  );
}

export function Empty({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof ImageIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line-strong bg-sand-soft/60 px-6 py-14 text-center">
      <Icon className="size-6 text-subtle" aria-hidden />
      <p className="font-medium text-ink">{title}</p>
      <p className="max-w-sm text-sm text-muted">{description}</p>
      {action}
    </div>
  );
}

/** Show/hide, with the word next to it so nobody has to guess what the switch does. */
export function VisibilityToggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
      <span className={checked ? 'text-ink' : 'text-subtle'}>{checked ? 'Shown' : 'Hidden'}</span>
    </label>
  );
}

function DeleteButton({
  what,
  onConfirm,
  pending,
}: {
  what: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${what}`}
        className="text-danger hover:bg-danger/10"
        onClick={() => setOpen(true)}
      >
        <Trash2 />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove {what}?</DialogTitle>
            <DialogDescription>
              It comes out of Studio straight away, and the uploaded image is deleted. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() => {
                onConfirm();
                setOpen(false);
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── How the slideshow plays ──────────────────────────────────────────────────

/** A labelled on/off row, which is most of the panel below. */
export function SettingSwitch({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-line-soft py-4 last:border-b-0">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-0.5 shrink-0" />
    </div>
  );
}

// ── Collaborations ───────────────────────────────────────────────────────────

function CollaborationsTab() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['content-manager', 'cafes'],
    queryFn: () => contentService.getCafes({ pageSize: 100 }),
  });

  const cafes = React.useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => a.order - b.order),
    [data],
  );

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['content-manager', 'cafes'] });
  };

  const create = useMutation({
    mutationFn: (input: CreateCafeInput) => contentService.createCafe(input),
    onSuccess: () => {
      refresh();
      toast.success('Collaboration added');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCafeInput }) =>
      contentService.updateCafe(id, input),
    onSuccess: () => {
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => contentService.deleteCafe(id),
    onSuccess: () => {
      refresh();
      toast.success('Collaboration removed');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const reorder = useMutation({
    mutationFn: (items: { id: string; order: number }[]) => contentService.reorderCafes(items),
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  });


  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Collaborations</CardTitle>
          <CardDescription>
            The cafés, restaurants and spaces photographers see in Studio. Drag to change their order.
          </CardDescription>
        </div>
        <CafeDialog
          title="Add a collaboration"
          submitLabel="Add collaboration"
          pending={create.isPending}
          onSubmit={(values) => create.mutate(values as CreateCafeInput)}
          trigger={
            <Button className="shrink-0">
              <Plus /> Add a collaboration
            </Button>
          }
        />
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        ) : cafes.length === 0 ? (
          <Empty
            icon={Store}
            title="No collaborations yet"
            description="Add the cafés and spaces ARTINU works with. Photographers see them in Studio in the order you set here."
            action={
              <CafeDialog
                title="Add a collaboration"
                submitLabel="Add collaboration"
                pending={create.isPending}
                onSubmit={(values) => create.mutate(values as CreateCafeInput)}
                trigger={
                  <Button>
                    <Plus /> Add a collaboration
                  </Button>
                }
              />
            }
          />
        ) : (
          <SortableRows
            items={cafes}
            onReorder={(next) =>
              reorder.mutate(next.map((cafe, index) => ({ id: cafe.id, order: index })))
            }
          >
            {(cafe, handle) => (
              <>
                {handle}

                <Photo
                  src={cafe.photoUrl}
                  alt=""
                  ratio="aspect-[4/3]"
                  className="w-24 shrink-0 rounded-md photo-edge"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{cafe.name}</p>
                  <p className="truncate text-sm text-muted">{cafe.description}</p>
                  {cafe.websiteUrl ? (
                    <a
                      href={cafe.websiteUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="mt-1 inline-flex items-center gap-1.5 text-xs text-bronze hover:underline"
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                      {cafe.websiteUrl}
                    </a>
                  ) : (
                    <p className="mt-1 text-xs text-subtle">No website address - the card will not link anywhere</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <VisibilityToggle
                    checked={cafe.isActive}
                    onChange={() => update.mutate({ id: cafe.id, input: { isActive: !cafe.isActive } })}
                    disabled={update.isPending}
                  />

                  <CafeDialog
                    title="Edit collaboration"
                    submitLabel="Save changes"
                    initial={cafe}
                    pending={update.isPending}
                    onSubmit={(values) => update.mutate({ id: cafe.id, input: values })}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Edit ${cafe.name}`}>
                        <Pencil />
                      </Button>
                    }
                  />

                  <DeleteButton
                    what={cafe.name}
                    onConfirm={() => remove.mutate(cafe.id)}
                    pending={remove.isPending}
                  />
                </div>
              </>
            )}
          </SortableRows>
        )}
      </CardContent>
    </Card>
  );
}

function CafeDialog({
  title,
  submitLabel,
  initial,
  trigger,
  onSubmit,
  pending,
}: {
  title: string;
  submitLabel: string;
  initial?: Cafe;
  trigger: React.ReactElement<{ onClick?: () => void }>;
  onSubmit: (values: UpdateCafeInput) => void;
  pending: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState(initial?.name ?? '');
  const [description, setDescription] = React.useState(initial?.description ?? '');
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(initial?.photoUrl ?? null);
  const [websiteUrl, setWebsiteUrl] = React.useState(initial?.websiteUrl ?? '');

  // Reopening after an edit elsewhere should show what is stored, not what was
  // typed the last time this dialog was open.
  React.useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setDescription(initial?.description ?? '');
    setPhotoUrl(initial?.photoUrl ?? null);
    setWebsiteUrl(initial?.websiteUrl ?? '');
  }, [open, initial]);

  const trimmedWebsite = websiteUrl.trim();
  const websiteLooksWrong =
    trimmedWebsite.length > 0 && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(trimmedWebsite);

  const complete = Boolean(name.trim() && description.trim() && photoUrl) && !websiteLooksWrong;

  return (
    <>
      {React.cloneElement(trigger, { onClick: () => setOpen(true) })}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              This is what photographers see in Studio, on their dashboard and under Installations.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[70vh] space-y-4 overflow-y-auto py-2 pr-1">
            <ImageField
              value={photoUrl}
              onChange={setPhotoUrl}
              folder="cafes"
              hint="A photograph of the space. JPG, PNG, WebP or AVIF, up to 25 MB."
            />

            <Field label="Name" htmlFor="cafe-name">
              <Input
                id="cafe-name"
                value={name}
                placeholder="Nibban Nosh"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>

            <Field label="One line about them" htmlFor="cafe-description">
              <Textarea
                id="cafe-description"
                rows={2}
                value={description}
                placeholder="What the space is, in a sentence."
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>

            <Field
              label="Website"
              htmlFor="cafe-website"
              hint="Optional. Kept with the collaboration's details."
              error={websiteLooksWrong ? 'Include the full address, starting with https://' : null}
            >
              <Input
                id="cafe-website"
                type="url"
                inputMode="url"
                value={websiteUrl}
                placeholder="https://example.com"
                invalid={websiteLooksWrong}
                onChange={(event) => setWebsiteUrl(event.target.value)}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={pending}
              disabled={!complete}
              onClick={() => {
                if (!complete || !photoUrl) return;
                onSubmit({
                  name: name.trim(),
                  description: description.trim(),
                  photoUrl,
                  websiteUrl: trimmedWebsite || null,
                });
                setOpen(false);
              }}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── The page ─────────────────────────────────────────────────────────────────

/*
  The redesigned public pages (src/redesign) are fixed designs that read none
  of the homepage records, so the homepage carousel, its slideshow settings and
  the featured photographs no longer change anything a visitor sees, and their
  editors were taken out of the Console rather than left to save into nothing.
  Their records and API are untouched.

  What stays is the café collaborations list: Studio still reads it, on the
  photographer's dashboard and on Installations.
*/
export default function ConsoleContentManagerPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Café collaborations"
        description="The cafés and spaces ARTINU works with. Photographers see them in Studio, on their dashboard and under Installations, in the order you set here. Changes are live as soon as you save."
      />
      <CollaborationsTab />
    </div>
  );
}

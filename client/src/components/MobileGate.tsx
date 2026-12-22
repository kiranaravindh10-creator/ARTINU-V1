import { mobileUpdateSchema, type MobileUpdateInput } from '@artinu/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { useLocation } from '@/lib/router';
import { activeSupportSession } from '@/lib/support-session';

/**
 * A mobile number is required on every ARTINU account.
 *
 * Registration always asked for one, but accounts set up from an application,
 * made by staff, or signed into with Google can have none. So once someone is
 * signed in without one - by password or by Google - this asks for it, and the
 * app does not continue until it is saved. It cannot be dismissed; signing out
 * is the only other way out.
 *
 * Not shown while staff are assisting someone's account (they must not type
 * the person's number for them), on the sign-in and account-recovery pages, or
 * when the server is in read-only mode and could not save it.
 */
const QUIET_PATHS = /^\/(signin|register|forgot-password|reset-password|verify-email|confirm-email)/;

export function MobileGate() {
  const { user, refresh, signOut } = useAuth();
  const { pathname } = useLocation();
  const [readOnly, setReadOnly] = React.useState(false);

  const form = useForm<MobileUpdateInput>({
    resolver: zodResolver(mobileUpdateSchema),
    defaultValues: { phone: '' },
  });

  const save = useMutation({
    mutationFn: async (input: MobileUpdateInput) => (await api.post('/users/me/mobile', input)).data,
    onSuccess: async () => {
      await refresh();
      toast.success('Mobile number saved');
    },
    onError: (error) => {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 503) setReadOnly(true);
      toast.error(errorMessage(error));
    },
  });

  const open =
    !!user && user.hasMobile === false && !readOnly && !QUIET_PATHS.test(pathname) && !activeSupportSession();
  if (!open) return null;

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent
        hideClose
        className="max-w-sm"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Add your mobile number</DialogTitle>
          <DialogDescription>
            ARTINU needs a mobile number on every account, so we can reach you about your work, orders and
            payments. It is not shown to anyone else.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((values) => save.mutate(values))} className="mt-2 space-y-4">
          <Field label="Mobile number" htmlFor="gate-mobile" error={form.formState.errors.phone?.message}>
            <Input
              id="gate-mobile"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
              placeholder="98765 43210"
              invalid={!!form.formState.errors.phone}
              {...form.register('phone')}
            />
          </Field>
          <Button type="submit" className="w-full" loading={save.isPending}>
            Save and continue
          </Button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="block w-full text-center text-xs text-subtle underline-offset-4 hover:underline"
          >
            Sign out instead
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

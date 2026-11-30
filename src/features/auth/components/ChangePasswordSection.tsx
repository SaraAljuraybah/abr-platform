import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { PasswordField } from '@/components/ui/password-field';
import { toastStore } from '@/components/ui/toast-store';
import { z } from '@/lib/zod-i18n';
import { useChangePassword } from '../api';
import { meetsPasswordRules } from '../schemas';
import { PasswordChecklist } from './PasswordChecklist';

const schema = z
  .object({
    current: z.string().min(1),
    password: z.string().min(1).refine(meetsPasswordRules),
    confirm: z.string().min(1),
  })
  .superRefine((values, ctx) => {
    if (values.confirm !== '' && values.confirm !== values.password) {
      ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'mismatch' });
    }
  });
type Values = z.infer<typeof schema>;

/**
 * "Change password" on /app/profile, for every role. Supabase Auth enforces the password rules
 * (config.toml); the checklist only mirrors them.
 */
export function ChangePasswordSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const change = useChangePassword();
  const errorRef = useRef<HTMLDivElement>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { current: '', password: '', confirm: '' },
  });
  const password = useWatch({ control, name: 'password' });

  useEffect(() => {
    if (change.error) errorRef.current?.focus();
  }, [change.error]);

  const kind = change.error?.kind;
  const errorText =
    kind === undefined
      ? null
      : kind === 'invalidCredentials'
        ? t('profile.password.wrongCurrent')
        : kind === 'resetLinkInvalid'
          ? t('profile.password.signInAgain')
          : t(`auth.errors.${kind}`);

  const passwordError = () => {
    const message = errors.password?.message;
    if (!message) return undefined;
    return message === 'validation.required'
      ? t('validation.required')
      : t('auth.signUp.passwordNotMet');
  };

  return (
    <section
      aria-labelledby="password-title"
      className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8"
    >
      <div>
        <h2 id="password-title" className="flex items-center gap-2 text-xl font-bold text-brand">
          <KeyRound aria-hidden="true" strokeWidth={1.75} className="size-5" />
          {t('profile.password.title')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('profile.password.intro')}</p>
      </div>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) =>
          void handleSubmit((values) => {
            change.mutate(
              { email, current: values.current, next: values.password },
              {
                onSuccess: () => {
                  reset();
                  toastStore.show(t('profile.password.done'));
                },
              },
            );
          })(event)
        }
      >
        {errorText && (
          <Callout ref={errorRef} tabIndex={-1} variant="error">
            <p>{errorText}</p>
          </Callout>
        )}
        <PasswordField
          label={t('profile.password.current')}
          autoComplete="current-password"
          error={errors.current ? t('validation.required') : undefined}
          {...register('current')}
        />
        <PasswordField
          label={t('profile.password.new')}
          autoComplete="new-password"
          error={passwordError()}
          details={<PasswordChecklist value={password} />}
          {...register('password')}
        />
        <PasswordField
          label={t('profile.password.confirm')}
          autoComplete="new-password"
          error={
            errors.confirm
              ? errors.confirm.message === 'mismatch'
                ? t('auth.reset.mismatch')
                : t('validation.required')
              : undefined
          }
          {...register('confirm')}
        />
        <Button
          type="submit"
          variant="outline"
          className="self-start"
          loading={change.isPending}
          loadingText={t('profile.password.saving')}
        >
          {t('profile.password.submit')}
        </Button>
      </form>
    </section>
  );
}

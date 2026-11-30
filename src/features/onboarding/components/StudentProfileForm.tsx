import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Resolver, type UseFormReturn, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox-group';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { TextField } from '@/components/ui/text-field';
import { toastStore } from '@/components/ui/toast-store';
import { validationMessage } from '@/lib/zod-i18n';
import { type OnboardingData, useSaveStudentProfile } from '../api';
import { type OnboardingValues, studentProfileSchema, type StudentProfileValues } from '../schemas';
import { AboutStep, LinksStep, SkillsStep, StudiesStep } from './StepFields';

/**
 * The student's profile on one page, in the same numbered sections partners get. Saves everything
 * at once; column grants, CHECKs and update_my_contact() decide what is stored. Leaving with unsaved
 * changes asks first.
 */
export function StudentProfileForm({ userId, data }: { userId: string; data: OnboardingData }) {
  const { t } = useTranslation();
  const save = useSaveStudentProfile(userId);
  const errorRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<StudentProfileValues>({
    resolver: zodResolver(studentProfileSchema) as unknown as Resolver<StudentProfileValues>,
    defaultValues: {
      ...data.values,
      linkedinUrl: data.contact.linkedinUrl ?? '',
      shareLinkedin: data.contact.shareLinkedin,
    },
  });
  const { isDirty } = form.formState;
  const linkedinUrl = useWatch({ control: form.control, name: 'linkedinUrl' });
  const blocker = useBlocker(isDirty && !save.isPending);

  useEffect(() => {
    if (save.error) errorRef.current?.focus();
  }, [save.error]);

  // The step fields are typed for the onboarding values, a subset of these.
  const steps = form as unknown as UseFormReturn<OnboardingValues>;
  const linkedinError = validationMessage(t, form.formState.errors.linkedinUrl?.message);

  const onSubmit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: () => {
        // The saved values become the new baseline, so the page is no longer "dirty".
        form.reset(form.getValues());
        setSaved(true);
        toastStore.show(t('profile.saved'));
      },
    });
  });

  const section = (n: number, title: string, children: React.ReactNode) => (
    <fieldset className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden="true" className="flex items-center gap-3 text-xl font-bold text-brand">
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-secondary text-sm text-primary">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </fieldset>
  );

  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          setSaved(false);
          void onSubmit(event);
        }}
        className="flex flex-col gap-6"
      >
        {save.error && (
          <Callout ref={errorRef} tabIndex={-1} variant="error">
            <p>{t(`onboarding.errors.${save.error.kind}`)}</p>
          </Callout>
        )}

        {section(
          1,
          t('onboarding.steps.about'),
          <AboutStep form={steps} universityName={data.universityName} />,
        )}
        {section(2, t('onboarding.steps.studies'), <StudiesStep form={steps} />)}
        {section(3, t('onboarding.steps.skills'), <SkillsStep form={steps} />)}
        {section(
          4,
          t('profile.linksTitle'),
          <>
            <LinksStep form={steps} />
            <TextField
              label={t('onboarding.partner.linkedin')}
              hint={t('onboarding.partner.linkedinHint')}
              type="url"
              inputMode="url"
              spellCheck={false}
              dir="ltr"
              placeholder="https://www.linkedin.com/in/username"
              error={linkedinError}
              {...form.register('linkedinUrl')}
            />
            {linkedinUrl.trim() !== '' && (
              <CheckboxField
                label={t('profile.shareLinkedin')}
                {...form.register('shareLinkedin')}
              />
            )}
            <p className="text-sm text-muted-foreground">{t('profile.sharingNote')}</p>
          </>,
        )}

        <div className="sticky bottom-0 z-10 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-md sm:flex-row sm:items-center sm:justify-end sm:p-5">
          <p role="status" className="flex items-center gap-1.5 text-sm text-success">
            {saved && !isDirty && !save.isPending && (
              <>
                <CircleCheck aria-hidden="true" strokeWidth={1.75} className="size-4" />
                {t('profile.savedInline')}
              </>
            )}
          </p>
          <Button type="submit" loading={save.isPending} loadingText={t('onboarding.saving')}>
            {t('profile.save')}
          </Button>
        </div>
      </form>

      <Dialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <DialogContent>
          <DialogTitle>{t('profile.unsaved.title')}</DialogTitle>
          <DialogDescription>{t('profile.unsaved.body')}</DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('profile.unsaved.stay')}
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={() => blocker.proceed?.()}>
              {t('profile.unsaved.leave')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

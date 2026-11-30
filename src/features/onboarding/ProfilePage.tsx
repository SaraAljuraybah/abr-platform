import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { useAuth } from '@/features/auth/auth-context';
import { ChangePasswordSection } from '@/features/auth/components/ChangePasswordSection';
import { useDirection } from '@/hooks/useDirection';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { LoadingScreen } from '@/routes/guards/LoadingScreen';
import { useOnboardingData } from './api';
import { PartnerOnboarding } from './components/PartnerOnboarding';
import { StudentProfileForm } from './components/StudentProfileForm';
import { type PartnerRole, usePartnerData } from './partner';

/**
 * /app/profile (inside RequireAuth and RequireOnboarding). Students edit their whole profile,
 * organizations and mentors the profile they submitted for verification, and everyone can change
 * their password. UX only: grants, CHECKs and RPCs decide what is stored.
 */
export function ProfilePage() {
  const { t } = useTranslation();
  const { session, role } = useAuth();
  useDocumentTitle(t('profile.metaTitle'));
  const userId = session?.user.id;
  const email = session?.user.email;

  let body: React.ReactNode = null;
  if (userId && role === 'student') body = <StudentProfile userId={userId} />;
  else if (userId && (role === 'organization' || role === 'mentor'))
    body = <PartnerProfile userId={userId} role={role} />;

  return (
    <section className="mx-auto flex w-full max-w-[720px] flex-col px-4 py-10 sm:px-6 sm:py-12">
      <Link
        to="/app"
        className="self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t('comingNext.backToDashboard')}
      </Link>
      <h1 className="auth-title mt-4 text-brand">{t('profile.title')}</h1>
      <p className="mt-2 mb-8 text-muted-foreground">
        {role === 'student'
          ? t('profile.studentIntro')
          : role === 'admin'
            ? t('profile.adminIntro')
            : t('onboarding.partner.editIntro')}
      </p>
      {email && (
        <p className="mb-6 text-sm text-muted-foreground">
          {t('profile.signedInAs')}{' '}
          <span dir="ltr" className="font-semibold text-foreground">
            {email}
          </span>
        </p>
      )}
      <div className="flex flex-col gap-10">
        {body}
        {email && <ChangePasswordSection email={email} />}
      </div>
    </section>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Callout variant="error" live>
      <p>{t('onboarding.errors.load')}</p>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        {t('onboarding.retry')}
      </Button>
    </Callout>
  );
}

function StudentProfile({ userId }: { userId: string }) {
  const { language } = useDirection();
  const query = useOnboardingData(userId, language);
  if (query.isPending) return <LoadingScreen />;
  if (query.isError) return <LoadFailed onRetry={() => void query.refetch()} />;
  return <StudentProfileForm userId={userId} data={query.data} />;
}

function PartnerProfile({ userId, role }: { userId: string; role: PartnerRole }) {
  const navigate = useNavigate();
  const query = usePartnerData(userId, role);
  if (query.isPending) return <LoadingScreen />;
  if (query.isError) return <LoadFailed onRetry={() => void query.refetch()} />;
  return (
    <PartnerOnboarding
      userId={userId}
      role={role}
      values={query.data}
      mode="edit"
      onSaved={() => void navigate('/app')}
    />
  );
}

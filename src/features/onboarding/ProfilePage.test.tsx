import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { changeLanguage } from '@/lib/i18n';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import { axeViolations } from '@/test/axe';
import { routes } from '@/test/routes';

const USER_ID = '00000000-0000-0000-0000-00000000000a';
const EMAIL = 'sara@ksu.edu.sa';
const copy = { en, ar } as const;
const AXE_TIMEOUT = 60_000;

type Row = Record<string, unknown>;
interface FakeDb {
  profiles: Map<string, Row>;
  student_profiles: Map<string, Row>;
  updates: { table: string; patch: Row }[];
  contact: Row | null;
  rpcs: { name: string; args: Row | undefined }[];
  signIns: Row[];
  passwordUpdates: Row[];
  signInError: { code: string; status: number } | null;
}

/** Stand-in for the calls /app/profile makes. RLS, grants and CHECKs are pgTAP's job. */
const db = vi.hoisted((): FakeDb => ({
  profiles: new Map(),
  student_profiles: new Map(),
  updates: [],
  contact: null,
  rpcs: [],
  signIns: [],
  passwordUpdates: [],
  signInError: null,
}));

vi.mock('@/lib/supabase', async () => {
  const { AuthApiError } = await import('@supabase/supabase-js');
  const session = {
    user: {
      id: '00000000-0000-0000-0000-00000000000a',
      email: 'sara@ksu.edu.sa',
      email_confirmed_at: '2026-11-05',
    },
  };
  const table = (name: string) =>
    name === 'student_profiles' ? db.student_profiles : name === 'profiles' ? db.profiles : null;
  return {
    supabase: {
      auth: {
        getSession: () => Promise.resolve({ data: { session }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
        signInWithPassword: (credentials: Row) => {
          db.signIns.push(credentials);
          const failure = db.signInError;
          return Promise.resolve({
            data: { session: failure ? null : session },
            error: failure ? new AuthApiError('x', failure.status, failure.code) : null,
          });
        },
        updateUser: (attributes: Row) => {
          db.passwordUpdates.push(attributes);
          return Promise.resolve({ data: { user: session.user }, error: null });
        },
      },
      from: (name: string) => ({
        select: () => ({
          eq: (_column: string, id: string) => {
            const read = () => Promise.resolve({ data: table(name)?.get(id) ?? null, error: null });
            return { single: read, maybeSingle: read };
          },
        }),
        update: (patch: Row) => ({
          eq: (_column: string, id: string) => ({
            select: () => {
              db.updates.push({ table: name, patch });
              const rows = table(name);
              const row = rows?.get(id);
              if (!rows || !row) return Promise.resolve({ data: [], error: null });
              rows.set(id, { ...row, ...patch });
              return Promise.resolve({ data: [{ id }], error: null });
            },
          }),
        }),
      }),
      rpc: (name: string, args?: Row) => {
        db.rpcs.push({ name, args });
        if (name === 'get_my_contact') {
          return Promise.resolve({ data: db.contact ? [db.contact] : [], error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
    },
  };
});

function seed() {
  db.updates = [];
  db.rpcs = [];
  db.signIns = [];
  db.passwordUpdates = [];
  db.signInError = null;
  db.contact = {
    contact_email: EMAIL,
    phone: '+966501234567',
    share_phone: true,
    linkedin_url: null,
    share_linkedin: false,
  };
  db.profiles.set(USER_ID, {
    role: 'student',
    verification_status: 'verified',
    onboarding_completed: true,
    onboarding_step: 4,
    full_name: 'Sara Student',
    bio: 'I build things.',
  });
  db.student_profiles.set(USER_ID, {
    major: 'cs',
    major_other: null,
    academic_level: 'undergraduate',
    graduation_year: '2027_or_later',
    skills: ['React'],
    interests: [],
    github_url: null,
    universities: { name_en: 'King Saud University', name_ar: 'جامعة الملك سعود' },
  });
}

function load() {
  const router = createMemoryRouter(routes, { initialEntries: ['/app/profile'] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(seed);
afterEach(async () => {
  await changeLanguage('en');
});

describe.each(['en', 'ar'] as const)('/app/profile for a student (%s)', (language) => {
  const t = copy[language];
  const p = t.profile;

  beforeEach(async () => {
    await changeLanguage(language);
  });

  const nameField = () =>
    screen.findByRole('textbox', { name: t.onboarding.about.fullName }, { timeout: 3000 });

  it('loads the saved profile and saves every section at once, without touching onboarding progress', async () => {
    const user = userEvent.setup();
    load();
    const name = await nameField();
    expect(name).toHaveValue('Sara Student');
    expect(screen.getByText(EMAIL)).toBeInTheDocument();

    // LinkedIn sharing only appears once there is a LinkedIn link.
    expect(screen.queryByRole('checkbox', { name: p.shareLinkedin })).not.toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: t.onboarding.partner.linkedin }),
      'linkedin.com/in/sara',
    );
    await user.click(screen.getByRole('checkbox', { name: p.shareLinkedin }));
    await user.clear(name);
    await user.type(name, 'Sara Alharbi');
    await user.click(screen.getByRole('button', { name: p.save }));

    await waitFor(() => {
      expect(db.rpcs).toContainEqual({
        name: 'update_my_contact',
        args: {
          p_phone: '+966501234567',
          p_linkedin_url: 'https://linkedin.com/in/sara',
          p_share_phone: true,
          p_share_linkedin: true,
        },
      });
    });
    await waitFor(() => {
      expect(db.updates.find((u) => u.table === 'profiles')?.patch).toEqual({
        full_name: 'Sara Alharbi',
        bio: 'I build things.',
      });
    });
    const student = db.updates.find((u) => u.table === 'student_profiles')?.patch;
    expect(student).toMatchObject({ major: 'cs', skills: ['React'] });
    expect(Object.keys(student ?? {})).not.toContain('onboarding_step');
    expect(await screen.findByText(p.savedInline)).toBeInTheDocument();
  });

  it('refuses a LinkedIn link that is not a profile, and sends nothing', async () => {
    const user = userEvent.setup();
    load();
    await nameField();
    const linkedin = screen.getByRole('textbox', { name: t.onboarding.partner.linkedin });
    await user.type(linkedin, 'https://example.com/me');
    await user.click(screen.getByRole('button', { name: p.save }));
    expect(linkedin).toHaveAccessibleDescription(expect.stringContaining(t.validation.linkedinUrl));
    expect(db.rpcs.some((call) => call.name === 'update_my_contact')).toBe(false);
  });

  it('changes the password after checking the current one', async () => {
    const user = userEvent.setup();
    load();
    await nameField();
    const region = screen.getByRole('region', { name: p.password.title });
    await user.type(within(region).getByLabelText(p.password.current), 'OldPassword1');
    await user.type(within(region).getByLabelText(p.password.new), 'NewPassword12');
    await user.type(within(region).getByLabelText(p.password.confirm), 'NewPassword12');
    await user.click(within(region).getByRole('button', { name: p.password.submit }));
    await waitFor(() => {
      expect(db.passwordUpdates).toEqual([{ password: 'NewPassword12' }]);
    });
    expect(db.signIns).toEqual([{ email: EMAIL, password: 'OldPassword1' }]);
  });

  it('a wrong current password is refused in plain language; a mismatch never calls the server', async () => {
    db.signInError = { code: 'invalid_credentials', status: 400 };
    const user = userEvent.setup();
    load();
    await nameField();
    const region = screen.getByRole('region', { name: p.password.title });
    await user.type(within(region).getByLabelText(p.password.current), 'Wrong');
    await user.type(within(region).getByLabelText(p.password.new), 'NewPassword12');
    await user.type(within(region).getByLabelText(p.password.confirm), 'NewPassword13');
    await user.click(within(region).getByRole('button', { name: p.password.submit }));
    expect(await within(region).findByText(t.auth.reset.mismatch)).toBeInTheDocument();
    expect(db.signIns).toHaveLength(0);

    await user.clear(within(region).getByLabelText(p.password.confirm));
    await user.type(within(region).getByLabelText(p.password.confirm), 'NewPassword12');
    await user.click(within(region).getByRole('button', { name: p.password.submit }));
    expect(await within(region).findByText(p.password.wrongCurrent)).toBeInTheDocument();
    expect(db.passwordUpdates).toHaveLength(0);
  });

  it(
    'has no axe violations',
    async () => {
      load();
      await nameField();
      expect(await axeViolations()).toEqual([]);
    },
    AXE_TIMEOUT,
  );
});

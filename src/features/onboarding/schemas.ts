import { OTHER } from '@shared/interest-options';
import { z } from '@/lib/zod-i18n';
import {
  ACADEMIC_LEVELS,
  FIELD_OF_STUDY,
  GITHUB_URL_PATTERN,
  GRADUATION_YEARS,
  INTERESTS,
  normalizeGithubUrl,
  normalizeSaudiMobile,
  ONBOARDING_LIMITS,
  type OnboardingStep,
} from './options';
import { LINKEDIN_PATTERN, withHttps } from './partner';

/**
 * One form state for all four steps, so Back never loses anything. Selects hold '' until chosen.
 * Each step validates only its own fields (stepSchemas). Messages are i18n keys (zod-i18n).
 */
export interface OnboardingValues {
  fullName: string;
  /** As typed; saved normalised to +9665XXXXXXXX (normalizeSaudiMobile). */
  phone: string;
  sharePhone: boolean;
  bio: string;
  major: string;
  majorOther: string;
  academicLevel: string;
  graduationYear: string;
  skills: string[];
  interests: string[];
  githubUrl: string;
}

const L = ONBOARDING_LIMITS;

const about = z.object({
  fullName: z.string().trim().min(L.fullName.min).max(L.fullName.max),
  // SCRUM-38: required for students; the server requires a phone to complete onboarding.
  phone: z
    .string()
    .trim()
    .min(1)
    .refine((value) => normalizeSaudiMobile(value) !== null, { message: 'validation.saudiMobile' }),
  sharePhone: z.boolean(),
  bio: z.string().trim().max(L.bio.max),
});

const studiesShape = z.object({
  major: z.enum(FIELD_OF_STUDY),
  majorOther: z.string(),
  academicLevel: z.enum(ACADEMIC_LEVELS),
  graduationYear: z.enum(GRADUATION_YEARS),
});

/** "Other" needs its own text, within the column's limits. */
function checkMajorOther(values: { major: string; majorOther: string }, ctx: z.RefinementCtx) {
  if (values.major !== OTHER) return;
  const length = values.majorOther.trim().length;
  const { min, max } = L.majorOther;
  const message =
    length === 0
      ? 'validation.required'
      : length < min
        ? `validation.tooShort:${String(min)}`
        : length > max
          ? `validation.tooLong:${String(max)}`
          : null;
  if (message) ctx.addIssue({ code: 'custom', path: ['majorOther'], message });
}

const studies = studiesShape.superRefine(checkMajorOther);

const skills = z.object({
  skills: z.array(z.string().trim().min(1).max(L.skills.chipMax)).max(L.skills.max),
  interests: z.array(z.enum(INTERESTS)).max(L.interests.max),
});

const links = z.object({
  githubUrl: z
    .string()
    .transform(normalizeGithubUrl)
    .refine((value) => value === '' || GITHUB_URL_PATTERN.test(value), {
      message: 'validation.githubUrl',
    }),
});

/**
 * /app/profile for students: every onboarding field at once, plus LinkedIn and whether to share it
 * (the contact fields a connection may reveal, Plan D-16).
 */
export interface StudentProfileValues extends OnboardingValues {
  linkedinUrl: string;
  shareLinkedin: boolean;
}

export const studentProfileSchema = about
  .extend(studiesShape.shape)
  .extend(skills.shape)
  .extend(links.shape)
  .extend({
    linkedinUrl: z
      .string()
      .transform(withHttps)
      .refine((value) => value === '' || LINKEDIN_PATTERN.test(value), {
        message: 'validation.linkedinUrl',
      }),
    shareLinkedin: z.boolean(),
  })
  .superRefine(checkMajorOther);

export const stepSchemas = { about, studies, skills, links } satisfies Record<
  OnboardingStep,
  z.ZodType
>;

export const emptyOnboarding: OnboardingValues = {
  fullName: '',
  phone: '',
  sharePhone: false,
  bio: '',
  major: '',
  majorOther: '',
  academicLevel: '',
  graduationYear: '',
  skills: [],
  interests: [],
  githubUrl: '',
};

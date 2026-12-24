// Every fact the site states, once: the city's files, the OS page and its terminal all read it, so they cannot disagree.
// Sources: public/resume/Topy_Tran_Resume_2026_AI_Workflows.pdf and, for a few product descriptions, the texts this page had before.
// Add nothing here that Topy did not write or confirm.

export const EMAIL = 'tranngochai171@gmail.com';
export const RESUME = '/resume/Topy_Tran_Resume_2026_AI_Workflows.pdf';
export const LINKEDIN = 'https://linkedin.com/in/topytran';
export const GITHUB = 'https://github.com/tranngochai171';

export type Accent = 'pink' | 'cyan';

export interface Work {
  /** Names the picture, the anchor (#work-slug) and the terminal file (slug.dossier). */
  slug: string;
  title: string;
  field: string;
  status: 'SHIPPED' | 'LIVE';
  accent: Accent;
  role: string;
  org: string;
  where: string;
  bullets: string[];
  impact: string;
  brief: string;
  built: string;
  tags: string[];
  /** The product's own public pages, labelled as such. Only links that were opened and work. */
  links: { label: string; href: string }[];
}

export const WORK: Work[] = [
  {
    slug: 'dalmore', title: 'Dalmore Group', field: 'FINTECH · SEC-REGULATED', status: 'SHIPPED', accent: 'pink',
    role: 'Frontend Developer', org: 'Adroit Technology Solutions', where: 'Los Angeles, CA · 2024 - Feb 2026',
    bullets: [
      '3 interconnected portals (investor, issuer, compliance) under SEC rules: Reg A, CF and D',
      'KYC/AML and sanctions checks via Persona, with role-based access and audit trails',
      'Payments by Stripe, Plaid, ACH and wire, for primary and secondary markets',
    ],
    impact: 'A fully auditable investing flow shipped under live SEC constraints, built in lockstep with compliance and C-suite on every release.',
    brief: 'A securities platform for a FINRA-registered broker-dealer running Reg A+, Reg CF and Reg D offerings across primary and secondary markets.',
    built: 'Three role-separated portals (investor, issuer and compliance) with Persona-driven KYC/AML and sanctions screening, granular role-based access and end-to-end audit trails. Payments run through Stripe, Plaid, ACH and wire, and documents are signed with BoldSign.',
    tags: ['React 18', 'TypeScript', 'Vite', 'Tailwind', 'Radix', 'Shadcn', 'TanStack Query', 'Zustand'],
    links: [{ label: 'Company site: dalmoregroup.com', href: 'https://dalmoregroup.com/' }],
  },
  {
    slug: 'pinnedgolf', title: 'Pinned Golf', field: 'GOLF TECH · SOCIAL + GPS', status: 'LIVE', accent: 'cyan',
    role: 'Software Developer', org: 'Insomnia Club', where: 'Remote · 2026 - Present',
    bullets: [
      'Own the social layer front to back: Flutter app + Ruby on Rails API',
      'Instagram-style follow graph (follow, accept, reject), and co-players who become friends the moment they join a round',
      'Course-ratings system with corrected aggregate averages',
    ],
    impact: 'Turned a solo scorekeeping app into a social one: golfers now follow each other, build rounds together and rate the courses they play.',
    brief: 'The companion app for Pinned’s Caddie GPS hardware: a digital caddie that maps courses, measures distances, keeps score and connects golfers.',
    built: 'The social and community layer end to end, across the Flutter client and the Rails server: the move from plain friends to an asymmetric follow graph, the friends, community and game-setup screens, adding players to a round, and course ratings.',
    tags: ['Flutter', 'Dart', 'Ruby on Rails', 'REST', 'PostgreSQL'],
    links: [
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=com.pinnedgolf.caddie' },
      { label: 'App Store', href: 'https://apps.apple.com/us/app/pinned-golf-app/id6760410749' },
    ],
  },
  {
    slug: 'nestwell', title: 'Nestwell', field: 'HEALTHTECH · 0 TO 1', status: 'LIVE', accent: 'cyan',
    role: 'Software Developer', org: 'Insomnia Club', where: 'Pompano Beach, FL · 2024 - Present',
    bullets: [
      'Built from scratch with Next.js 14 App Router + tRPC + Supabase',
      'Config-driven quiz engine, environmental scoring, PDF reports, SimpleLab test-kit marketplace',
      '600+ Vitest tests, Playwright E2E, RLS across 16 tables and 20+ migrations',
    ],
    impact: 'From a blank repo to a live product: people assess their home, order and pay for lab tests, and get a personal report.',
    brief: 'A home-health platform: it scores air, water, soil and radiation around a home, and sells the lab tests to check them.',
    built: 'The whole product: quiz, scoring and reports, then a full shop with Stripe Payment Elements and webhook-driven order fulfillment, real-time notifications, and memberships with a referral program on Stripe billing.',
    tags: ['Next.js 14', 'tRPC', 'Supabase', 'Stripe', 'Tailwind', 'Vitest', 'Playwright'],
    links: [{ label: 'Live site: gonestwell.com', href: 'https://www.gonestwell.com/' }],
  },
  {
    slug: 'zeligate', title: 'Zeligate', field: 'AI · HR-TECH', status: 'SHIPPED', accent: 'pink',
    role: 'Frontend Developer', org: 'Freelance', where: 'Gold Coast, QLD · 2024 - 2025',
    bullets: [
      'AI candidate shortlisting + ranking with 60-second highlight reels',
      'ATS connections for 50+ platforms, including Greenhouse, Workday and BambooHR',
      'Interview scheduling that understands time zones',
    ],
    impact: 'Less coordination work and faster screening for recruiters with a high volume of applicants.',
    brief: 'An AI recruitment platform that shortlists and ranks candidates for high-volume hiring teams.',
    built: 'The shortlisting and ranking interface with structured interview data and highlight reels, job-board and application management, the ATS connection screens, and the scheduling and availability booking system.',
    tags: ['React', 'Next.js', 'TypeScript'],
    links: [{ label: 'Company site: zeligate.ai', href: 'https://www.zeligate.ai/' }],
  },
  {
    slug: 'trailer2you', title: 'Trailer2you', field: 'ECOMMERCE · MARKETPLACE', status: 'SHIPPED', accent: 'cyan',
    role: 'Fullstack Developer', org: 'Spritely Apps', where: 'Robina, QLD · 2022 - 2024',
    bullets: [
      '70% hands-on lead on the customer and admin portals',
      'Stripe booking payments, deposits, damage-protection add-ons',
      'Mentored junior developers and cut pull-request turnaround significantly',
    ],
    impact: 'Served thousands of Australian customers through more than two years of bi-weekly releases.',
    brief: 'A trailer-hire marketplace with separate customer and admin portals.',
    built: 'The customer booking app and the admin portal in React, Next.js, MUI and Node.js, released through Azure DevOps CI/CD, with real-time booking payments, deposits and damage-protection add-ons on Stripe.',
    tags: ['React', 'Next.js', 'MUI', 'Node.js', 'Azure DevOps'],
    links: [], // trailer2you.com.au no longer serves the product (checked December 2026)
  },
];

/** Keeps these words on one line. */
export const whole = (words: string) => words.replace(/ /g, '\u00a0');

export const FACTS = [
  { k: 'BASED IN', v: `${whole('Ho Chi Minh City')}, Vietnam (GMT+7)` },
  { k: 'REMOTE SINCE 2021', v: 'Teams in the US, Australia and Denmark' },
  { k: 'EDUCATION 2014-2019', v: `Bachelor of Engineering, ${whole('Ho Chi Minh City')} University of Technology and Education` },
  { k: 'LANGUAGES', v: ['English (fluent)', 'Vietnamese (native)', 'Japanese (N5)'].map(whole).join(', ') },
];

export const JOBS: { period: string; role: string; org: string; place: string; did: string; accent: Accent }[] = [
  { period: '2024 - Present', role: 'Software Developer', org: 'Insomnia Club', place: 'Pompano Beach (Remote)', accent: 'pink', did: 'Built Nestwell, a home-health platform, from the ground up. Now building the social side of Pinned Golf, live on Google Play.' },
  { period: '2024 - Feb 2026', role: 'Frontend Developer', org: 'Adroit Technology Solutions', place: 'Los Angeles (Remote)', accent: 'pink', did: 'Three SEC-regulated portals for Dalmore Group, with identity checks, document signing, and payments by Stripe, Plaid, ACH and wire.' },
  { period: '2024 - 2025', role: 'Frontend Developer', org: 'Zeligate', place: 'Gold Coast (Remote)', accent: 'pink', did: 'The screens of an AI hiring platform: candidate ranking, highlight reels and interview booking across time zones.' },
  { period: '2022 - 2024', role: 'Fullstack Developer', org: 'Spritely Apps', place: 'Robina (Remote)', accent: 'pink', did: 'Led Trailer2you, 70% hands-on. Sole frontend developer on two more products: an emergency-medication app and a mindfulness app’s admin portal.' },
  { period: '2021 - 2022', role: 'Software Developer', org: 'RocketCart', place: 'Garden Grove (Remote)', accent: 'cyan', did: 'Founding engineer. Built a Korean grocery startup’s platform from the ground up: shop, checkout and warehouse tools behind free next-morning delivery in 5 California counties. Backed by co-founders of Coupang and Mercari.' },
  { period: '2021', role: 'Frontend Developer', org: 'Kodebaze', place: 'Copenhagen (Remote)', accent: 'cyan', did: 'Construction-management CMS for Aarsleff, with a drag-and-drop calendar for vehicles, employees and project timelines.' },
  { period: '2020 - 2021', role: 'Frontend Web Developer', org: 'CyberLogitec', place: 'Singapore (On-site)', accent: 'cyan', did: 'OPUS9, an award-winning digital freight broker: pricing, routing and delivery tracking, in daily contact with the US team.' },
];

/** The years of experience come first where these are shown; they follow the calendar (lib/experience.ts). */
export const STATS: { n: number; plus?: Accent; label: string }[] = [
  { n: JOBS.length, label: 'COMPANIES' },
  { n: 10, plus: 'pink', label: 'PROJECTS SHIPPED' },
  { n: 600, plus: 'cyan', label: 'TESTS WRITTEN' },
];

export const STACK: { label: string; accent: Accent; items: string[] }[] = [
  { label: 'FRONTEND', accent: 'pink', items: ['React 18', 'Next.js', 'TypeScript', 'Tailwind', 'Shadcn/ui', 'Radix', 'MUI', 'Ant Design'] },
  { label: 'MOBILE', accent: 'cyan', items: ['Flutter', 'Dart'] },
  { label: 'BACKEND', accent: 'pink', items: ['NestJS', 'Node.js', 'Ruby on Rails', 'tRPC', 'GraphQL', 'REST', 'Express', 'PostgreSQL'] },
  { label: 'PAYMENTS', accent: 'cyan', items: ['Stripe', 'Plaid', 'Persona KYC/AML', 'BoldSign'] },
  { label: 'STATE', accent: 'pink', items: ['TanStack Query', 'Zustand', 'Jotai', 'Redux Toolkit', 'React Hook Form', 'Zod'] },
  { label: 'CLOUD', accent: 'cyan', items: ['AWS', 'Supabase', 'Vercel', 'Azure DevOps', 'Docker'] },
  { label: 'TESTING', accent: 'pink', items: ['Vitest', 'Playwright', 'React Testing Library'] },
  { label: 'AI TOOLS', accent: 'cyan', items: ['Claude Code', 'Cursor', 'MCP servers', 'Skills', 'Hooks', 'Subagents'] },
];

/** The road every AI-assisted change takes, in order. */
export const GATES = [
  { name: 'Plan', how: 'A planner agent drafts the approach before any code.' },
  { name: 'Stress-test', how: 'The plan has to survive hard questions first.' },
  { name: 'TDD', how: 'Tests come first, with an agent as guide.' },
  { name: 'Code review', how: 'A reviewer agent, then me: I read every diff.' },
  { name: 'Security review', how: 'A separate agent looks only for security holes.' },
  { name: 'Ship', how: 'Only after types, lint, every test and a live browser check.' },
];

export const AI_TOOLS: { label: string; accent: Accent; text: string }[] = [
  { label: 'CLAUDE CODE // 2026 - PRESENT', accent: 'pink', text: 'My main coding agent. I write its project Skills, its Subagents, and the Hooks that check quality before and after each commit.' },
  { label: 'CONNECTED TOOLS // MCP', accent: 'cyan', text: 'Playwright, Figma and Supabase are wired in, for browser testing and design tokens inside the loop.' },
  { label: 'CURSOR // 2024 - 2025', accent: 'pink', text: 'Production code from v0.x to v2.0, up to parallel agents on separate git worktrees.' },
];

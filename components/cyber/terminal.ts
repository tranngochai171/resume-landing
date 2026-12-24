import { getYearsOfExperience } from '../../lib/experience';
import { AI_TOOLS, EMAIL, FACTS, GATES, GITHUB, JOBS, LINKEDIN, STACK, WORK, type Accent } from './resume';

const P = '#FF2D95', CY = '#00E5FF', G = '#27e08a', M = '#8f8fab', W = '#fff', R = '#ff6b6b';
export const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const c = (t: string, col: string) => `<span style="color:${col}">${esc(t)}</span>`;
const ink = (a: Accent) => (a === 'pink' ? P : CY);
const bare = (url: string) => url.replace('https://', '');

export interface ExecResult { out?: string; clear?: boolean; resume?: boolean; openId?: string; breach?: boolean }

const COMMANDS: [string, string][] = [
  ['help', 'this list'],
  ['ls', 'list files'],
  ['cat <file>', 'read a file'],
  ['whoami', 'the short version'],
  ['open <section>', 'jump there (about/work/experience/stack/workflow/contact)'],
  ['stack', 'tech stack'],
  ['experience', 'work history'],
  ['workflow', 'how I build with AI'],
  ['resume', 'open the CV'],
  ['breach', 'launch the breach minigame'],
  ['hire', 'start a conversation'],
  ['social', 'links'],
  ['clear', 'clear screen'],
];

export function terminalData(years = getYearsOfExperience()) {
  const stack = STACK.map((g) => c(g.label.padEnd(10), ink(g.accent)) + esc(g.items.join(' · '))).join('\n');
  const experience = JOBS.map((j) => c(j.period.padEnd(17), CY) + esc(j.org) + c(` · ${j.role}`, M)).join('\n');
  const workflow = [
    c('# HOW I BUILD WITH AI', W),
    ...GATES.map((g) => c(g.name.toUpperCase().padEnd(17), CY) + esc(g.how)),
    ...AI_TOOLS.map((t) => `${c(t.label, P)}\n${esc(t.text)}`),
  ].join('\n');
  const contact = `${c('email    ', M)}${c(EMAIL, CY)}\n${c('location ', M)}${esc(FACTS[0].v)}\n${c('status   ', M)}${c('available for contract & full-time', G)}`;
  const files = [
    {
      name: 'about.md', color: CY,
      body: `${c('# TOPY // Tran Ngoc Hai', W)}\nSenior fullstack developer, ${years}+ years. FinTech · HealthTech · SaaS · eCommerce · sports-tech.\nWeb and mobile: React / Next.js and Flutter up front, Node / NestJS and Rails on the back, deep Stripe.\n`
        + FACTS.map((f) => c(`${f.k.toLowerCase()}: `, M) + esc(f.v)).join('\n'),
    },
    ...WORK.map((w) => ({
      name: `${w.slug}.dossier`, color: ink(w.accent),
      body: `${c(w.title.toUpperCase(), W)}${c(`  · ${w.field}`, M)}\n${esc(`${w.role} · ${w.org} (${w.where})`)}\n${w.bullets.map((b) => `• ${esc(b)}`).join('\n')}\n${c('impact: ', M)}${esc(w.impact)}`,
    })),
    { name: 'stack.cfg', color: G, body: stack },
    { name: 'experience.log', color: G, body: experience },
    { name: 'workflow.md', color: G, body: workflow },
    { name: 'contact.vcf', color: G, body: contact },
  ];
  const help = [
    c('COMMANDS', M),
    ...COMMANDS.map(([cmd, what]) => `  ${c(cmd.padEnd(16), CY)}${esc(what)}`),
    c('tip: try ', M) + c('cat nestwell.dossier', P),
  ].join('\n');
  const whoami = `${c('topy', G)} - senior fullstack developer\n${years}+ years shipping production web & mobile apps. FinTech, HealthTech, SaaS, eCommerce, sports-tech.\nType ${c('hire', P)} to start a conversation.`;
  const social = `${c('LinkedIn ', M)}${bare(LINKEDIN)}\n${c('GitHub   ', M)}${bare(GITHUB)}\n${c('Resume   ', M)}type ${c('resume', P)} to open it`;
  const hire = `${c('// LET’S BUILD', P)}\nTell me what you’re shipping and your timeline.\nI’ll reply within ~24h. Opening the transmission console…`;
  return { files, help, whoami, stack, experience, workflow, social, contact, hire };
}

/** Every name `open` understands, and the section it leads to. */
const SECTIONS = new Map(Object.entries({
  top: 'top', home: 'top', about: 'about', work: 'work', projects: 'work', experience: 'ledger', ledger: 'ledger',
  stack: 'stack', workflow: 'workflow', ai: 'workflow', terminal: 'terminal', breach: 'breach', contact: 'contact',
}));

export function terminalExec(name: string, args: string[], d: ReturnType<typeof terminalData>): ExecResult {
  switch (name) {
    case '': return {};
    case 'help': case '?': return { out: d.help };
    case 'ls': case 'dir': return { out: d.files.map((f) => c(f.name, f.color)).join('   ') };
    case 'cat': case 'less': case 'more': {
      if (!args[0]) return { out: c('usage: cat <file> - try: ', M) + d.files.map((f) => f.name).join(', ') };
      const key = args[0].toLowerCase();
      const f = d.files.find((x) => x.name === key) ?? d.files.find((x) => x.name.split('.')[0] === key.split('.')[0]);
      return { out: f ? f.body : c(`cat: ${args[0]}: no such file`, R) };
    }
    case 'whoami': return { out: d.whoami };
    case 'stack': return { out: d.stack };
    case 'experience': case 'ledger': return { out: d.experience };
    case 'workflow': case 'ai': return { out: d.workflow };
    case 'social': case 'links': return { out: d.social };
    case 'contact': return { out: d.contact, openId: 'contact' };
    case 'hire': return { out: d.hire, openId: 'contact' };
    case 'resume': case 'cv': return { out: c('opening resume.pdf …', G), resume: true };
    case 'breach': case 'hack': case 'play': case 'game': return { out: c('booting breach protocol … ', G) + c('intercept the daemon before the trace locks you out.', M), openId: 'breach', breach: true };
    case 'open': case 'cd': case 'goto': {
      const id = SECTIONS.get((args[0] || '').toLowerCase().replace(/[/]/g, ''));
      if (!id) return { out: c('open: unknown section. try about/work/experience/stack/workflow/contact', R) };
      return { out: c(`navigating to /${id} …`, G), openId: id };
    }
    case 'clear': return { clear: true };
    case 'sudo': return { out: c('permission granted - you already have my attention. type ', M) + c('hire', P) + c('.', M) };
    case 'date': {
      let s = '';
      try { s = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()); } catch { s = new Date().toString(); }
      return { out: s + c('  (HCMC)', M) };
    }
    case 'echo': return { out: esc(args.join(' ')) };
    case 'rm': case 'del': return { out: c('rm: nice try.', R) };
    case 'exit': case 'quit': return { out: c('there’s no escape. type ', M) + c('hire', P) + c('.', M) };
    default: return { out: c(`command not found: ${name} - type `, M) + c('help', CY) };
  }
}

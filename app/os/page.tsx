import type { Metadata } from 'next';
import { CyberHome } from '@/components/cyber/CyberHome';
import { getYearsOfExperience } from '@/lib/experience';

// `/` is the 3D Neon City, so /os is its own page: TOPY.OS as a flat, readable résumé.
const TITLE = 'Tran Ngoc Hai (Topy) | Senior Fullstack Developer | TOPY.OS';
const DESCRIPTION =
  'Résumé of Tran Ngoc Hai (Topy), Senior Fullstack Developer: products shipped in FinTech, HealthTech, SaaS, eCommerce and sports-tech, stack and AI workflow.';
const SOCIAL = `${getYearsOfExperience()}+ years building web and mobile products end to end, from SEC-regulated investing portals to a live golf app.`;
const IMAGE = { url: '/og-os.jpg', width: 1200, height: 630, alt: 'Tran Ngoc Hai, Senior Fullstack Developer, beside screens of Dalmore, Pinned Golf, Nestwell, Zeligate and Trailer2you' };

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/os' },
  openGraph: {
    title: TITLE,
    description: SOCIAL,
    url: 'https://topy-tran.vercel.app/os',
    type: 'website',
    images: [IMAGE],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: SOCIAL, images: [IMAGE] },
};

export default function OsPage() {
  return <CyberHome />;
}

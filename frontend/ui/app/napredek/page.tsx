'use client';

import dynamic from 'next/dynamic';

// stran bere žeton iz localStorage, zato se izriše samo v brskalniku
const ProgressPage = dynamic(() => import('./ProgressPage'), { ssr: false });

export default function Progress() {
  return <ProgressPage />;
}
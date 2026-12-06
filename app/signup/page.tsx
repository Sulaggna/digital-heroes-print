import { Suspense } from 'react';
import { AuthForm } from '@/components/AuthForm';

export const metadata = { title: 'Create your account' };

export default function Page() {
  return (
    <div className="wrap flex justify-center py-16">
      <div className="crop w-full max-w-sm rounded-tile bg-paper p-8">
        <span className="crop-b" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="mb-6 mt-1 text-sm text-ink-soft">Save designs, approve proofs and reorder in one click.</p>
        <Suspense><AuthForm mode="signup" /></Suspense>
      </div>
    </div>
  );
}

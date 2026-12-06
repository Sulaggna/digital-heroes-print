import { Suspense } from 'react';
import { AuthForm } from '@/components/AuthForm';

export const metadata = { title: 'Sign in' };

export default function Page() {
  return (
    <div className="wrap flex justify-center py-16">
      <div className="crop w-full max-w-sm rounded-tile bg-paper p-8">
        <span className="crop-b" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-ink-soft">Pick up your orders, proofs and saved designs.</p>
        <Suspense><AuthForm mode="login" /></Suspense>
      </div>
    </div>
  );
}

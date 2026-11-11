import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: '입장' };

export default function LoginPage() {
  return (
    <main className="login-page">
      <span className="eyebrow">PRIVATE WARDROBE</span>
      <h1 className="brand">MAISON EUN</h1>
      <Suspense><LoginForm /></Suspense>
    </main>
  );
}

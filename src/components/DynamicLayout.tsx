import { connection } from 'next/server';

/** Renders the admin pages per request, which the CSP nonce in proxy.ts requires. */
export default async function DynamicLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return children;
}

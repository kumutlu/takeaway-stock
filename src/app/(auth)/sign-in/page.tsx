import GoogleLogin from "@/components/google-login";
import Link from "next/link";
import { signInWithPassword } from "../login/actions";
import SignInForm from "@/components/sign-in-form";

import {ready} from "@/lib/firebase/session";
export const dynamic="force-dynamic";
export default async function SignInPage({
  searchParams
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  if(!await ready())return <main className="mx-auto max-w-lg p-10"><h1 className="text-2xl font-semibold">Wrap’n Bowl Orders</h1><p className="my-5">Stock transfer is pending. Please continue using the current app.</p><a className="ui-btn" href="https://takeaway-stock.vercel.app/">Open current app</a></main>;
  const error = typeof searchParams.error === "string" ? searchParams.error : "";
  const message = typeof searchParams.message === "string" ? searchParams.message : "";

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="w-full max-w-md rounded-3xl border border-ink-100 bg-white/95 p-8 shadow-card">
        <p className="text-xs uppercase tracking-[0.3em] text-ink-400">Wrap'n Bowl</p>
        <h1 className="mt-2 text-3xl font-semibold text-ink-900">Sign in</h1>
        <p className="mt-2 text-sm text-ink-500">Welcome back. Use your email and password.</p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-600">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700">
            {message}
          </div>
        )}

        <SignInForm action={signInWithPassword} error={error} />

        <div className="mt-3 flex items-center justify-between text-xs text-ink-500">
          <Link className="ui-focus transition-colors duration-200 hover:text-ink-700" href="/forgot-password">
            Forgot password?
          </Link>
          <Link className="ui-focus transition-colors duration-200 hover:text-ink-700" href="/sign-up">
            Create account
          </Link>
        </div>

        <GoogleLogin />
      </div>
    </main>
  );
}

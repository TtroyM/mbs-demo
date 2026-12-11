import Image from "next/image";
import type { ReactNode } from "react";
import { LanguageSwitch } from "@/components/language-switch";
import { signInPhoto } from "@/lib/photos";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-brand-green-deep px-4 py-10">
      {/* One of our steel frames going up, washed in brand green so the form stays easy to read. */}
      <Image
        src={signInPhoto}
        alt=""
        fill
        placeholder="blur"
        fetchPriority="high"
        loading="eager"
        sizes="100vw"
        className="-z-20 object-cover"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-green-deep/90 via-brand-green-dark/80 to-brand-green-deep/95"
      />

      {/* Pick a language before signing in; the whole app follows it. First thing on screen so nobody misses it. */}
      <div className="mb-6">
        <LanguageSwitch tone="dark" />
      </div>
      <Image
        src="/brand/logo-green.svg"
        alt="May Building Solutions LLC"
        width={150}
        height={122}
        loading="eager"
        className="drop-shadow-[0_6px_16px_rgba(0,0,0,0.35)]"
      />
      <div className="mt-4 mb-6 h-1 w-24 rounded-full bg-brand-yellow" />
      <div className="w-full max-w-sm rounded-lg border-t-4 border-brand-yellow bg-white p-6 shadow-2xl shadow-black/40">
        {children}
      </div>
      <p className="mt-6 text-xs text-green-50/80">© May Building Solutions LLC</p>
    </div>
  );
}

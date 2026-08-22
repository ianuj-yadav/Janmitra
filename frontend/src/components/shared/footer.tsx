import Link from "next/link";

import { Logo } from "@/components/shared/logo";

export function Footer() {
  return (
    <footer className="bg-[#301e14] text-[#f6f6f6]">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="space-y-4">
          <Logo light />
          <p className="max-w-xs text-sm leading-relaxed text-[#c4af93]">
            Making Government Services Accessible, Intelligent &amp; Inclusive
            for Every Citizen.
          </p>
          <p className="text-xs text-[#83664b]">
            जनमित्र — जन का मित्र · Your AI companion for government services
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#c4af93]">
            Explore
          </h3>
          <ul className="space-y-2 text-sm">
            <li><Link className="hover:text-[#beddb0]" href="/schemes">Scheme Explorer</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/eligibility">Eligibility Checker</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/chat">AI Chat</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/documents">Document Vault</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#c4af93]">
            Account
          </h3>
          <ul className="space-y-2 text-sm">
            <li><Link className="hover:text-[#beddb0]" href="/login">Login</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/register">Register</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/dashboard">Dashboard</Link></li>
            <li><Link className="hover:text-[#beddb0]" href="/profile">Profile</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#c4af93]">
            Languages
          </h3>
          <p className="text-sm leading-7 text-[#f6f6f6]/90">
            हिन्दी · বাংলা · தமிழ் · తెలుగు · मराठी · ગુજરાતી · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · English
          </p>
          <p className="mt-4 text-xs text-[#83664b]">
            10 Indian languages · voice-first · low-bandwidth friendly
          </p>
        </div>
      </div>
      <div className="border-t border-[#5c4134]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#83664b] sm:flex-row sm:px-6">
          <span>© 2026 JanMitra AI · Built for Digital India</span>
          <span className="flex gap-4">
            <span>Privacy</span>
            <span>Terms</span>
            <span>Accessibility Statement</span>
          </span>
        </div>
      </div>
    </footer>
  );
}

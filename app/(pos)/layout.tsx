// app/(pos)/layout.tsx — POS and KDS: full-screen, no sidebar, touch-first.
// Auth is gated by proxy.ts (/pos and /kds are in PRIVATE_PAGE_PREFIXES).
export default function PosLayout({ children }: { children: React.ReactNode }) {
	return <div className="min-h-dvh bg-canvas text-text-900">{children}</div>;
}

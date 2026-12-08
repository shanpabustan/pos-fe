// app/(console)/console/layout.tsx — the Platform Console frame. It has its own
// shell, session and cookies, and shares only the design system with the Back
// Office. Gated in proxy.ts by the console cookie (login is the exception).
import type { Metadata } from "next";
import { ConsoleShell } from "./ConsoleShell";

export const metadata: Metadata = { title: { default: "Platform Console", template: "%s · Platform Console" } };

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
	return <ConsoleShell>{children}</ConsoleShell>;
}

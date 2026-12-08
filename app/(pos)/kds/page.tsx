// app/(pos)/kds/page.tsx — Kitchen Display (Frontend-Build.md §7.2).
import type { Metadata } from "next";
import { KdsBoard } from "./KdsBoard";

export const metadata: Metadata = { title: "Kitchen display" };

export default function KdsPage() {
	return <KdsBoard />;
}

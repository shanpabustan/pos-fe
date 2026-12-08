// app/(pos)/pos/page.tsx — the POS terminal (Frontend-Build.md §6).
// A client-only page: no server features, so it can move into a static export
// for the Electron shell unchanged.
import type { Metadata } from "next";
import { PosApp } from "./components/PosApp";

export const metadata: Metadata = { title: "POS terminal" };

export default function PosPage() {
	return <PosApp />;
}

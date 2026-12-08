// app/(pos)/pos/customer-display/page.tsx — the shopper-facing second screen.
// Read-only: it only listens to the till on a BroadcastChannel, so it needs no
// login and never touches the API. Open it from the till's shift menu and drag
// the window to the second monitor (the Electron shell will do that itself).
import type { Metadata } from "next";
import { CustomerDisplay } from "./CustomerDisplay";

export const metadata: Metadata = { title: "Customer display" };

export default function CustomerDisplayPage() {
	return <CustomerDisplay />;
}

// app/(private)/unauthorized/page.tsx — 401, inside the app shell.
// proxy.ts rewrites blocked private pages here (the URL stays the same), and
// useApi() sends users here when their session has expired.
import type { Metadata } from "next";
import Unauthorized from "@/shared/ui/Unauthorized";

export const metadata: Metadata = {
	title: "Unauthorized",
	description: "You do not have permission to view this page.",
};

export default function UnauthorizedPage() {
	return <Unauthorized />;
}

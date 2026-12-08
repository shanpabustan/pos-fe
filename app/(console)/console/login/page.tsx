import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsoleLogin } from "./ConsoleLogin";

export const metadata: Metadata = { title: "Platform Console · Sign in" };

export default function ConsoleLoginPage() {
	return (
		<Suspense>
			<ConsoleLogin />
		</Suspense>
	);
}

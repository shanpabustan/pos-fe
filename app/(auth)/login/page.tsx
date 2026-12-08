// app/(auth)/login/page.tsx — email + password, then the tenant picker when the
// user belongs to several organisations (Frontend-Build.md §3.2).
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
	return (
		<Suspense>
			<LoginForm />
		</Suspense>
	);
}

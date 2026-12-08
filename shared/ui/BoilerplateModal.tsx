// shared/ui/BoilerplateModal.tsx — "View Boilerplate" guide on the homepage.
// A quick, accurate tour of the template for developers starting a project.
// Keep it in sync with the code (scripts in package.json, proxy.ts,
// services/api, env vars); README.md has the long-form details.
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
	ArrowRight,
	Boxes,
	Check,
	Copy,
	FolderTree,
	Network,
	Rocket,
	ShieldCheck,
	type LucideIcon,
} from "lucide-react";
import { Button, IconButton, buttonStyles } from "./Button";
import { Callout } from "./Callout";
import { Dialog } from "./Dialog";
import { Tabs } from "./Tabs";

// ── Small building blocks ────────────────────────────────────────────────────

const c = (text: string) => (
	<code className="rounded bg-text-100 px-1.5 py-0.5 font-mono text-[13px] text-text-800">{text}</code>
);

function CodeSnippet({ code, title }: { code: string; title?: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="overflow-hidden rounded-lg border border-text-200 bg-text-50">
			<div className="flex h-9 items-center justify-between border-b border-text-200 pl-3 pr-1.5">
				<span className="truncate font-mono text-xs text-text-500">{title ?? "terminal"}</span>
				<IconButton
					variant="ghost"
					size="xs"
					aria-label={copied ? "Copied" : "Copy code"}
					icon={copied ? <Check /> : <Copy />}
					onClick={async () => {
						try {
							await navigator.clipboard.writeText(code);
							setCopied(true);
							setTimeout(() => setCopied(false), 1500);
						} catch {
							// Clipboard unavailable (insecure origin); nothing to do.
						}
					}}
				/>
			</div>
			<pre className="overflow-x-auto p-3 text-[13px] leading-relaxed">
				<code className="font-mono text-text-800">{code}</code>
			</pre>
		</div>
	);
}

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<h3 className="text-base font-semibold text-text-900">{title}</h3>
				{description && <p className="text-sm leading-relaxed text-text-600">{description}</p>}
			</div>
			{children}
		</section>
	);
}

function Table({ head, rows }: { head: [string, string]; rows: [ReactNode, ReactNode][] }) {
	return (
		<div className="overflow-x-auto rounded-lg border border-text-200">
			<table className="w-full text-left text-sm">
				<thead className="bg-text-50 text-xs text-text-500">
					<tr>
						<th className="px-3 py-2 font-medium">{head[0]}</th>
						<th className="px-3 py-2 font-medium">{head[1]}</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-text-100">
					{rows.map(([a, b], i) => (
						<tr key={i} className="align-top">
							<td className="whitespace-nowrap px-3 py-2">{a}</td>
							<td className="px-3 py-2 text-text-600">{b}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function Steps({ steps }: { steps: { title: string; body: ReactNode }[] }) {
	return (
		<ol className="space-y-4">
			{steps.map((step, i) => (
				<li key={step.title} className="flex gap-3">
					<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
						{i + 1}
					</span>
					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-sm font-semibold text-text-900">{step.title}</p>
						{step.body}
					</div>
				</li>
			))}
		</ol>
	);
}

// ── Tabs ─────────────────────────────────────────────────────────────────────

function StartHere({ onNavigate }: { onNavigate: () => void }) {
	const links: { href: string; label: string; note: string }[] = [
		{ href: "/components", label: "Component library", note: "Ready-made UI components with live examples" },
		{ href: "/dashboard", label: "Dashboard example", note: "Sidebar, header, tables, dialogs and forms in action" },
		{ href: "/staff", label: "Staff example", note: "Table, filters, dialogs and validated forms" },
	];

	return (
		<div className="space-y-8">
			<p className="text-sm leading-relaxed text-text-700">
				This template is a ready-to-build <strong>Next.js 16</strong> app for Bakawan projects. It comes with
				route groups for public and signed-in pages, an auth gate, a server-side API layer that works with either
				the backend or the API gateway, and the unified component library. Clone it, rename it, and start on your
				features instead of setup.
			</p>

			<Section title="Get it running">
				<Steps
					steps={[
						{
							title: "Install dependencies",
							body: (
								<>
									<CodeSnippet code="npm install" />
									<p className="text-xs text-text-500">Requires Node.js 20.9 or later.</p>
								</>
							),
						},
						{
							title: "Add your environment values",
							body: (
								<p className="text-sm leading-relaxed text-text-600">
									{c(".env")} only holds safe placeholders. Create {c(".env.local")} (it&apos;s gitignored)
									and fill in the values for your API mode. The <strong>Calling APIs</strong> tab lists
									which ones you need.
								</p>
							),
						},
						{
							title: "Start the dev server",
							body: (
								<>
									<CodeSnippet code="npm run dev" />
									<p className="text-xs text-text-500">Then open http://localhost:3000.</p>
								</>
							),
						},
					]}
				/>
			</Section>

			<Section title="Everyday commands">
				<Table
					head={["Command", "What it does"]}
					rows={[
						[c("npm run dev"), "Dev server with hot reload"],
						[c("npm run build"), "Production build. Also type-checks and fails on TypeScript errors"],
						[c("npm run start"), "Runs the production build"],
						[c("npm run lint"), "ESLint (Next.js + TypeScript rules)"],
						[c("npx tsc --noEmit"), "Type-check only, without building"],
					]}
				/>
			</Section>

			<Section title="Look around">
				<ul className="grid gap-3 sm:grid-cols-3">
					{links.map((l) => (
						<li key={l.href}>
							<Link
								href={l.href}
								onClick={onNavigate}
								className="group flex h-full flex-col gap-1 rounded-lg border border-text-200 p-3 transition-colors hover:border-brand/40 hover:bg-brand-subtle"
							>
								<span className="flex items-center gap-1 text-sm font-medium text-text-900">
									{l.label}
									<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
								</span>
								<span className="text-xs leading-relaxed text-text-500">{l.note}</span>
							</Link>
						</li>
					))}
				</ul>
			</Section>
		</div>
	);
}

const TREE = `app/
├── (auth)/               Sign-in flow (add your login page here)
├── (private)/             Signed-in area (sidebar + header layout)
│   ├── dashboard/
│   └── staff/
├── (public)/              Pages anyone can open (not-found)
├── (docs)/components/     The component library docs
├── api/                   Route handlers: the browser's only way to the backend
│   ├── auth/  public/  private/
├── layout.tsx             Root layout: font + toasts
└── page.tsx               This homepage
shared/
├── ui/                    Unified components (Button, Table, Dialog…)
├── layout/                AppShell, Sidebar, navigation.ts, SiteHeader
├── lib/cn.ts              Class name helper
└── fonts.ts               App font (Inter by default)
services/
├── api/                   ApiEndpoint · ApiWrapper (backend | gateway) · ApiHelper
└── helper/encryption.ts   Encrypts the auth cookie
hooks/useApi.ts            Client-side fetch to your own /api routes
proxy.ts                   Auth gate for private pages and APIs`;

function Structure() {
	return (
		<div className="space-y-8">
			<Section title="What's where" description="The folders you'll touch most.">
				<CodeSnippet code={TREE} title="project root" />
			</Section>

			<Section
				title="Where does my code go?"
				description="Keep feature code next to its page. Move it to shared/ only once a second feature needs it."
			>
				<Table
					head={["I'm adding…", "Put it in"]}
					rows={[
						["A signed-in page", <>{c("app/(private)/<feature>/page.tsx")}, an entry in {c("shared/layout/navigation.ts")}, and its path in {c("proxy.ts")}</>],
						["A component for one feature", c("app/(private)/<feature>/components/")],
						["A component for several features", <>{c("shared/ui/")} (check the component library first)</>],
						["A hook or types for one feature", <>{c("<feature>/hooks/")} and {c("<feature>/models/")}</>],
						["A backend endpoint", <>{c("services/api/ApiEndpoint.ts")} + a route in {c("app/api/")}</>],
					]}
				/>
			</Section>

			<Section title="Feature folder shape">
				<CodeSnippet
					title="app/(private)/<feature>/"
					code={`<feature>/
├── components/   UI used only by this feature
├── hooks/        State and data logic (useSomething.ts)
├── models/       Types and interfaces
└── page.tsx      The route itself`}
				/>
			</Section>
		</div>
	);
}

function RoutingAuth() {
	return (
		<div className="space-y-8">
			<Section
				title="Route groups"
				description="Folders in parentheses group pages without adding to the URL. Each group has its own layout."
			>
				<Table
					head={["Group", "Used for"]}
					rows={[
						[c("(public)"), "Pages anyone can open, e.g. /not-found"],
						[c("(auth)"), "Sign-in flow (no login page yet; add yours here)"],
						[c("(private)"), "The signed-in app with sidebar and header, e.g. /dashboard, /staff"],
						[c("(docs)"), "The component library at /components"],
					]}
				/>
			</Section>

			<Section title="Protecting a page" description={<>All auth checks happen in {c("proxy.ts")} (Next.js 16&apos;s name for middleware), before a page renders.</>}>
				<Callout tone="warning">
					A page in app/(private)/ is only protected if its path is listed in PRIVATE_PAGE_PREFIXES. A new page
					that isn&apos;t listed is public. Today the list contains only /staff.
				</Callout>
				<CodeSnippet
					title="proxy.ts"
					code={`// Add every private route's path here
const PRIVATE_PAGE_PREFIXES = ["/staff", "/reports"];`}
				/>
				<p className="text-sm leading-relaxed text-text-600">
					A visitor without the {c("auth_token")} cookie sees the Unauthorized page, and the URL stays the same.
				</p>
			</Section>

			<Section title="API routes follow their folder">
				<Table
					head={["Path", "Access"]}
					rows={[
						[c("/api/auth/*"), "Open (sign-in endpoints)"],
						[c("/api/public/*"), "Open"],
						[c("/api/private/*"), <>Needs the {c("auth_token")} cookie. Without it the response is 401 with retCode 104, and {c("useApi()")} sends the user to the 401 page.</>],
					]}
				/>
			</Section>
		</div>
	);
}

function CallingApis() {
	const flow = ["Component", "useApi()", "/api route", "apiRequest()", "backend or gateway"];

	return (
		<div className="space-y-8">
			<Section
				title="How a request travels"
				description="The browser never talks to the backend directly. It calls your own /api routes, which run on the server, so URLs and secrets stay private."
			>
				<ol className="flex flex-wrap items-center gap-2 text-sm">
					{flow.map((step, i) => (
						<li key={step} className="flex items-center gap-2">
							<span className="rounded-md border border-text-200 bg-surface px-2.5 py-1 font-mono text-[13px] text-text-800">
								{step}
							</span>
							{i < flow.length - 1 && <ArrowRight aria-hidden className="size-3.5 text-text-400" />}
						</li>
					))}
				</ol>
				<p className="text-xs text-text-500">{c("app/api/auth/login/route.ts")} is a working example of the route handler step.</p>
			</Section>

			<Section title="Add an endpoint in three steps">
				<Steps
					steps={[
						{
							title: "Register it once",
							body: (
								<CodeSnippet
									title="services/api/ApiEndpoint.ts"
									code={`"GET-STAFF-LIST": {
  path: "/staff",              // supports :params, e.g. /staff/:id
  apiCode: "GET-STAFF-LIST",   // gateway mode
  isPublic: false,             // backend mode: public or private base URL
  method: "GET",
  requireAuth: true,
},`}
								/>
							),
						},
						{
							title: "Expose it with a thin route handler",
							body: (
								<CodeSnippet
									title="app/api/private/staff/route.ts"
									code={`import { NextResponse } from "next/server";
import { handleRouteError } from "@/services/api/ApiHelper";
import { apiRequest } from "@/services/api/ApiWrapper";

export async function GET() {
  try {
    const result = await apiRequest<never, Staff[]>("GET-STAFF-LIST");
    return NextResponse.json(result.data, { status: result.status });
  } catch (error) {
    return handleRouteError(error); // right status code, clears cookie on 104
  }
}`}
								/>
							),
						},
						{
							title: "Call it from the page",
							body: (
								<CodeSnippet
									title="app/(private)/staff/hooks/useStaff.ts"
									code={`const { request } = useApi();
const toast = useAppToast();

try {
  const res = await request<Staff[]>("/api/private/staff");
  setStaff(res.data);
} catch (err) {
  toast.error(getErrorMessage(err));
}`}
								/>
							),
						},
					]}
				/>
			</Section>

			<Section
				title="Backend or gateway mode"
				description={<>Set {c("ENVIRONMENT_USER")} in .env.local. Your code doesn&apos;t change between modes; {c("apiRequest()")} picks the right implementation.</>}
			>
				<Table
					head={["Mode", "Variables to set"]}
					rows={[
						[c("backend"), <>{c("API_BASE_URL")}, {c("API_BASE_URL_PUBLIC")}, {c("API_BASE_URL_PRIVATE")}</>],
						[c("gateway"), <>{c("GATEWAY_API_URL")}, {c("APP_SEAL")}, {c("APP_CODE")}</>],
						["Both", <>{c("ENCRYPTION_KEY")}: 32 random bytes, base64 (encrypts the auth cookie)</>],
					]}
				/>
				<CodeSnippet code="openssl rand -base64 32   # generates an ENCRYPTION_KEY" />
			</Section>
		</div>
	);
}

function UiConventions({ onNavigate }: { onNavigate: () => void }) {
	return (
		<div className="space-y-8">
			<Section
				title="Use the component library"
				description="Buttons, inputs, tables, dialogs, toasts and more are built from the UI/UX team's Figma specs. Check the library before building your own."
			>
				<CodeSnippet
					title="any page"
					code={`import { Button } from "@/shared/ui/Button";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { Plus } from "lucide-react";

const toast = useAppToast();

<Button leftIcon={<Plus />} onClick={() => toast.success("Saved.")}>
  New record
</Button>`}
				/>
				<Link href="/components" onClick={onNavigate} className={buttonStyles({ variant: "secondary", size: "sm" })}>
					Browse the component library
					<ArrowRight />
				</Link>
			</Section>

			<Section title="House rules">
				<ul className="space-y-2.5 text-sm leading-relaxed text-text-700">
					{[
						<>Use TypeScript types everywhere; avoid {c("any")}.</>,
						<>Only {c("services/api/")} talks to the backend. Don&apos;t call {c("fetch")} to it from components or route handlers.</>,
						<>Keep route handlers thin: read the request, call {c("apiRequest()")}, return, and pass errors to {c("handleRouteError()")}.</>,
						<>Style with the design tokens ({c("bg-brand")}, {c("text-danger")}) instead of hex colors, and merge classes with {c("cn()")}.</>,
						<>Use icons from {c("lucide-react")} only.</>,
						<>This is Next.js 16: APIs differ from older versions. Check {c("node_modules/next/dist/docs/")} before using a Next.js API (see AGENTS.md).</>,
					].map((rule, i) => (
						<li key={i} className="flex gap-2.5">
							<Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-fg" />
							<span>{rule}</span>
						</li>
					))}
				</ul>
			</Section>
		</div>
	);
}

// ── Modal ────────────────────────────────────────────────────────────────────

interface BoilerplateModalProps {
	isOpen: boolean;
	onClose: () => void;
}

const TAB_ICONS: Record<string, LucideIcon> = {
	start: Rocket,
	structure: FolderTree,
	routing: ShieldCheck,
	api: Network,
	ui: Boxes,
};

export default function BoilerplateModal({ isOpen, onClose }: BoilerplateModalProps) {
	const tab = (value: string, label: string, content: ReactNode) => {
		const Icon = TAB_ICONS[value];
		return { value, label, icon: <Icon />, content };
	};

	return (
		<Dialog
			open={isOpen}
			onClose={onClose}
			size="xl"
			title="Template guide"
			description="Everything you need to start building on this template, in five short sections."
			footer={
				<>
					<p className="mr-auto self-center text-xs text-text-500">More detail in README.md at the project root.</p>
					<Button variant="neutral" onClick={onClose}>
						Close
					</Button>
				</>
			}
		>
			<Tabs
				variant="track"
				size="sm"
				aria-label="Guide sections"
				panelClassName="pt-2"
				items={[
					tab("start", "Start here", <StartHere onNavigate={onClose} />),
					tab("structure", "Project structure", <Structure />),
					tab("routing", "Routing & auth", <RoutingAuth />),
					tab("api", "Calling APIs", <CallingApis />),
					tab("ui", "UI & conventions", <UiConventions onNavigate={onClose} />),
				]}
			/>
		</Dialog>
	);
}

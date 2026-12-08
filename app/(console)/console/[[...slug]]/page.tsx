// app/(console)/console/[[...slug]]/page.tsx — every Platform Console screen.
import { ConsoleRouter } from "../../_screens/registry";

export default async function ConsolePage({ params }: PageProps<"/console/[[...slug]]">) {
	const { slug } = await params;
	return <ConsoleRouter path={(slug ?? []).join("/")} />;
}

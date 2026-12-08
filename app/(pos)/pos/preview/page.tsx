// app/(pos)/pos/preview/page.tsx — development only. Shows the cashier sign-in
// screen with a sample terminal so it can be reviewed without pairing a device.
// In production this route does not exist.
import { notFound } from "next/navigation";
import { PinLogin } from "../components/PinLogin";

export default function PosLoginPreview() {
	if (process.env.NODE_ENV === "production") notFound();
	return <PinLogin device={{ terminalId: "preview", terminalName: "POS-01", locationId: "preview", locationName: "SM North Branch" }} />;
}

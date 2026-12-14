import QRCode from "qrcode";
import { Landing } from "@/features/demo/components/Landing";

export const dynamic = "force-dynamic";

export default async function Page() {
  const base = process.env.APP_BASE_URL || "http://localhost:3000";
  const tryUrl = `${base.replace(/\/$/, "")}/try`;
  return <Landing qr={await QRCode.toDataURL(tryUrl, { margin: 1, width: 320 })} tryUrl={tryUrl} />;
}

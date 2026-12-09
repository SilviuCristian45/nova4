import type { Metadata } from "next";
import { InstrumentShowcase } from "./instrument-showcase";

export const metadata: Metadata = {
  title: "Instrument UI Spec",
  robots: { index: false, follow: false },
};

export default function InstrumentDevPage() {
  return <InstrumentShowcase />;
}

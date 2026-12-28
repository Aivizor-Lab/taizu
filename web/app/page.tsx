import type { Metadata } from "next";
import TaizuApp from "@/components/TaizuApp";
import JsonLd from "@/components/JsonLd";
import { ORGANIZATION, PRODUCT } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <>
      <JsonLd data={{ ...PRODUCT, creator: ORGANIZATION }} />
      <TaizuApp />
    </>
  );
}

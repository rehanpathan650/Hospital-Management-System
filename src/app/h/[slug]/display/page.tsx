import { notFound } from "next/navigation";
import { hospitalBySlug } from "@/lib/hospitals";
import { DisplayBoard } from "@/app/display/board";

export const metadata = { title: "Waiting room" };

export default async function HospitalDisplayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await hospitalBySlug(slug))) notFound();
  return <DisplayBoard feed={`/api/h/${slug}/display`} />;
}

"use client";

import { useParams } from "next/navigation";
import WrappedApp from "@/components/WrappedApp";

export default function SharedRetrospectivePage() {
  const params = useParams<{ id: string }>();
  return <WrappedApp shareId={params.id} />;
}

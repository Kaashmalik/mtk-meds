"use client";

import { Counter } from "@/components/Counter";
import { TillShell } from "@/components/TillShell";

export default function SalePage() {
  return <TillShell>{(onChange) => <Counter onSaved={onChange} />}</TillShell>;
}

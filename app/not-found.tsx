import type { Metadata } from "next";
import Link from "next/link";
import { Message } from "./message.tsx";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Message title="Page not found">
      There is nothing at this address. <Link href="/">Go to the recipes</Link>
    </Message>
  );
}

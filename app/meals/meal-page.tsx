import Link from "next/link";
import type { ReactNode } from "react";
import page from "../(book)/book-page.module.css";

type Props = { title: string; back?: { href: string; text: string }; children: ReactNode };

/** A page about meals, with the way back that a phone's home screen does not give. */
export function MealPage({ title, back, children }: Props) {
  return (
    <main id="page" tabIndex={-1} className={`book ${page.page}`}>
      {back && (
        <Link href={back.href} prefetch={false} className={page.back}>
          {back.text}
        </Link>
      )}
      <h1 dir="auto">{title}</h1>
      {children}
    </main>
  );
}

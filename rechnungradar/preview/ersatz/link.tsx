import type { ComponentProps } from "react";
import { push } from "../router";

/** Ersetzt next/link. Eine echte Adresse gäbe es im Rahmen der Vorschau nicht, darum steht dort nur „#“. */
export default function Link({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href="#"
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
        push(href);
      }}
    />
  );
}

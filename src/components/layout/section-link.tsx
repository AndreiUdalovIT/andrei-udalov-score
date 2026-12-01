import Link from 'next/link';
import type { ComponentProps } from 'react';

type SectionLinkProps = ComponentProps<'a'> & { href: string };

export function SectionLink(props: SectionLinkProps) {
  // Resolve the cookie-dependent league redirect on a fresh document request.
  if (props.href === '/leagues') return <a {...props} />;

  return <Link {...props} />;
}

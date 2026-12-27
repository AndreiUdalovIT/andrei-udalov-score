import Link from 'next/link';

import { SearchActionButton } from '@/components/layout/search-button';
import { StatusPage } from '@/components/layout/status-page';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <StatusPage
      role="status"
      code="404"
      title="Команда не найдена"
      text="Возможно, ссылка устарела. Найдите клуб по названию или сокращению."
      actions={
        <>
          <SearchActionButton>Найти команду</SearchActionButton>
          <Button size="lg" variant="outline" className="lg:h-10" asChild>
            <Link href="/leagues">К лигам</Link>
          </Button>
          <Button size="lg" variant="outline" className="lg:h-10" asChild>
            <Link href="/">На главную</Link>
          </Button>
        </>
      }
    />
  );
}

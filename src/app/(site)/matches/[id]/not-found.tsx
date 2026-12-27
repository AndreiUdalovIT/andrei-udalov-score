import Link from 'next/link';

import { SearchActionButton } from '@/components/layout/search-button';
import { StatusPage } from '@/components/layout/status-page';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <StatusPage
      role="status"
      code="404"
      title="Матч не найден"
      text="Возможно, ссылка устарела или матч ещё не появился в расписании."
      actions={
        <>
          <SearchActionButton>Найти команду</SearchActionButton>
          <Button size="lg" variant="outline" className="lg:h-10" asChild>
            <Link href="/calendar">Календарь матчей</Link>
          </Button>
          <Button size="lg" variant="outline" className="lg:h-10" asChild>
            <Link href="/">На главную</Link>
          </Button>
        </>
      }
    />
  );
}

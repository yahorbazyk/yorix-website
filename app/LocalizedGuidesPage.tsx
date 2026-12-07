import pilots from './article/pilot-articles.generated.json';
import { getLocalizedTopicPages } from './article-localizations';
import { GuidesIndex } from './home/GuidesIndex';
import { siteCopy } from './i18n';
import type { Locale } from './locales';

// Seasonal guides lead their hub until the date passes; then the entry can be removed.
const seasonal: Partial<Record<Locale, { slug: string; until: string }>> = {
  es: { slug: 'navidad-y-fiestas-sueno-del-bebe', until: '2027-01-15' },
};

function withSeasonalFirst<T extends { slug: string }>(locale: Locale, guides: T[]) {
  const pin = seasonal[locale];
  if (!pin || new Date().toISOString().slice(0, 10) >= pin.until) return guides;
  return [...guides.filter(guide => guide.slug === pin.slug), ...guides.filter(guide => guide.slug !== pin.slug)];
}

export function LocalizedGuidesPage({ locale }: { locale: Locale }) {
  const copy = siteCopy(locale);

  return (
    <GuidesIndex
      body={copy.guides.body}
      cta={copy.home.cta}
      eyebrow={copy.guides.eyebrow}
      footer={copy.articleUi.footer}
      guides={withSeasonalFirst(locale, [...getLocalizedTopicPages(locale).filter(page => !pilots.some(p => p.locale === locale && p.slug === page.slug)).map(page => ({ ...page, href: `/${locale}/${page.slug}` })), ...pilots.filter(p => p.locale === locale).map(p => ({ ...p, href: `/${locale}/${p.slug}` }))])}
      home={`/${locale}`}
      locale={locale}
      title={copy.guides.title}
    />
  );
}

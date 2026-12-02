import type { Metadata } from 'next';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import pilots from './pilot-articles.generated.json';
import { articleLanguages } from '../article-metadata';
import { SiteHeader } from '../SiteHeader';
import { SellerFooter } from '../SellerFooter';
import { siteCopy } from '../i18n';
import type { SiteLocale } from '../i18n';
import { appStoreUrl } from '../content';
import './english-article.css';

type Pilot = (typeof pilots)[number];
export const getPilot = (locale: string, slug: string) => pilots.find(p => p.locale === locale && p.slug === slug);
const languages = (p: Pilot) => p.type === 'LANG-ONLY' ? { [p.locale]: p.canonical, 'x-default': p.canonical } : articleLanguages(p.slug);
const copy = {
  de: { language: 'de', ogLocale: 'de_DE', sources: '## Quellen', nav: 'Brotkrumennavigation', home: 'Start', guides: 'Ratgeber', table: 'Übersichtstabelle', cta: 'Yorix im App Store ausprobieren', byAge: 'Schlafregression nach Alter' },
  pt: { language: 'pt-BR', ogLocale: 'pt_BR', sources: '## Fontes', nav: 'Navegação estrutural', home: 'Início', guides: 'Guias', table: 'Tabela informativa', cta: 'Experimentar o Yorix na App Store', byAge: 'Regressão do sono por idade' },
  es: { language: 'es', ogLocale: 'es_ES', sources: '## Fuentes', nav: 'Migas de pan', home: 'Inicio', guides: 'Guías', table: 'Tabla informativa', cta: 'Probar Yorix en la App Store', byAge: 'Regresión del sueño por edad' },
  ar: { language: 'ar', ogLocale: 'ar_AR', sources: '## المصادر', nav: 'مسار التنقل', home: 'الرئيسية', guides: 'الأدلة', table: 'جدول معلومات', cta: 'جرّبي Yorix على App Store', byAge: 'تراجع النوم حسب العمر' },
  tr: { language: 'tr', ogLocale: 'tr_TR', sources: '## Kaynaklar', nav: 'Sayfa yolu', home: 'Ana sayfa', guides: 'Rehberler', table: 'Bilgi tablosu', cta: "Yorix'i App Store'da dene", byAge: 'Yaşa göre uyku gerilemesi' },
} as const;
const figurePattern = /<figure>\s*<img ([^>]*)>\s*<figcaption>([\s\S]*?)<\/figcaption>\s*<\/figure>/g;
type Figure = { src: string; alt: string; width: number; height: number; caption: string };
// Bodies render with skipHtml, so each figure becomes a placeholder line; the
// placeholder keeps the figure's line count so source anchors stay aligned.
function extractFigures(body: string) {
  const figures: Figure[] = [];
  const text = body.replace(figurePattern, (block, attributes: string, caption: string) => {
    const attribute = (name: string) => attributes.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
    figures.push({ src: attribute('src'), alt: attribute('alt'), width: Number(attribute('width')), height: Number(attribute('height')), caption: caption.trim() });
    return `@@figure-${figures.length - 1}@@` + '\n'.repeat(block.split('\n').length - 1);
  });
  return { text, figures };
}
const ageMonths = (slug: string) => {
  const [, value, unit] = slug.match(/(\d+)(?:-\d+)?-(month|year)/) ?? [, '0', 'month'];
  return Number(value) * (unit === 'year' ? 12 : 1);
};
export function pilotMetadata(p: Pilot): Metadata {
  const ui = copy[p.locale as keyof typeof copy];
  return { title: { absolute: p.title }, description: p.description, alternates: { canonical: p.canonical, languages: languages(p) }, openGraph: { title: p.title, description: p.description, url: p.canonical, type: 'article', locale: ui.ogLocale, images: ['/og.png'] } };
}
export function PilotArticlePage({ article: p }: { article: Pilot }) {
  const ui = copy[p.locale as keyof typeof copy];
  const locale = p.locale as SiteLocale;
  const languagePaths = Object.fromEntries(Object.entries(languages(p)).filter(([language]) => language !== 'x-default')) as Partial<Record<SiteLocale, string>>;
  const sourceStart = p.body.indexOf(ui.sources);
  const sourceLines = Object.fromEntries(p.body.split('\n').map((line, i) => [i + 1, p.body.slice(0, p.body.indexOf(line)).length >= sourceStart ? line.match(/^(\d+)\. /)?.[1] : undefined]).filter(([, n]) => n));
  const { text, figures } = extractFigures(p.body.replace(/\[(\d+)\](?!\()/g, (citation, n: string) => Object.values(sourceLines).includes(n) ? `[${n}](#quelle-${n})` : citation));
  const ages = p.slug.includes('/') ? [] : pilots.filter(child => child.locale === p.locale && child.slug.startsWith(`${p.slug}/`)).sort((a, b) => ageMonths(a.slug) - ageMonths(b.slug));
  return <main className="home-page min-h-screen text-white" lang={ui.language}>
    <SiteHeader locale={locale} languagePaths={languagePaths} />
    <article className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <nav aria-label={ui.nav} className="mb-8 text-[#C7D2FE]"><Link href={`/${p.locale}`} prefetch={false} target="_top">{ui.home}</Link> / <Link href={`/${p.locale}/guides`} prefetch={false} target="_top">{ui.guides}</Link> / {p.heading}</nav>
      <div className="english-article-prose"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
        li: ({ node, children }) => <li id={sourceLines[node?.position?.start.line ?? 0] ? `quelle-${sourceLines[node?.position?.start.line ?? 0]}` : undefined}>{children}</li>,
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Wide tables need keyboard scrolling.
        table: ({ children }) => <section className="article-table-scroll" aria-label={ui.table} tabIndex={0}><table>{children}</table></section>,
        p: ({ children }) => {
          const figure = typeof children === 'string' ? figures[Number(children.match(/^@@figure-(\d+)@@$/)?.[1] ?? NaN)] : undefined;
          return figure ? <figure className="article-figure"><img src={figure.src} alt={figure.alt} width={figure.width} height={figure.height} loading="lazy" decoding="async" /><figcaption>{figure.caption}</figcaption></figure> : <p>{children}</p>;
        },
        a: ({ href, children }) => <a href={href} rel={href?.startsWith('http') ? 'noopener' : undefined}>{children}</a>,
      }}>{text}</ReactMarkdown></div>
      {ages.length > 0 && <nav aria-label={ui.byAge} className="english-article-prose mt-8"><h2>{ui.byAge}</h2><ul>{ages.map(child => <li key={child.slug}><Link href={`/${child.locale}/${child.slug}`} prefetch={false} target="_top">{child.title.replace(/ \| Yorix$/, '')}</Link></li>)}</ul></nav>}
      {!p.body.includes('id6788705252') && <a href={appStoreUrl(`guide-${p.locale}-${p.slug}`)} className="mt-8 inline-flex rounded-full bg-[#4F46E5] px-6 py-3 font-semibold">{ui.cta}</a>}
    </article>
    <SellerFooter home={`/${p.locale}`} locale={locale} note={siteCopy(locale).home.footer} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(p.schema).replace(/</g, '\\u003c') }} />
  </main>;
}

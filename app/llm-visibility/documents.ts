import english from '../article/english-articles.generated.json';
import pilots from '../article/pilot-articles.generated.json';
import { getLocalizedTopicPage, getLocalizedTopicPages, getArticleUiCopy } from '../article-localizations';
import { siteCopy, type SiteLocale } from '../i18n';
import { isLocale } from '../locales';
import { type TopicPage } from '../content';
import { privacySections, privacyTitle } from '../subscription/legal/Privacy';
import { termsSections, termsTitle } from '../subscription/legal/Terms';
import { type LegalSection } from '../subscription/legal/LegalBody';
import { editionLabel } from '../subscription/legal/versions';
import { sellerLine } from '../subscription/legal/SellerBlock';
import { serviceOperator } from '../subscription/merchant';
import { articleExtras } from '../article-ui';

const table = (rows: string[][]) => rows.map((row) => `| ${row.map((cell) => cell.replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`).join('\n');
function topicMarkdown(page: TopicPage, locale: Parameters<typeof getArticleUiCopy>[0]) {
  const ui = getArticleUiCopy(locale);
  const extra = articleExtras(locale);
  const namedRows = page.sampleRows.every((row) => !/^\d+$/.test(row.label));
  const scenario = page.scenarioRows || (extra.hasDefaults && namedRows ? page.sampleRows.slice(0, 5).map((row, index) => ({time: extra.scenarioTimes[index] || '', event: row.label, watch: row.note, yorix: extra.scenarioYorix(row.value)})) : []);
  const diagnostics = page.diagnosticRows || (extra.hasDefaults ? extra.diagnosticRows : []);
  return [`# ${page.title}`, ui.practicalGuide, page.intro, `## ${extra.shortAnswer}`, ...(page.quickAnswer || [page.description, ...page.checklist.slice(0, 3)]).slice(0, 4),
    ...page.sections.flatMap((section) => [`## ${section.heading}`, ...section.body]),
    `## ${ui.quickReference}`, table([['', '', ''], ['---', '---', '---'], ...page.sampleRows.map((row) => [row.label, row.value, row.note])]),
    ...(scenario.length ? [`## ${extra.exampleDay}`, ...scenario.map((row) => `${row.time} — ${row.event}\n\n${row.watch}\n\n${row.yorix}`)] : []),
    ...(diagnostics[0] ? [`## ${extra.tip}`, `${diagnostics[0].observation} ${diagnostics[0].action}`] : []),
    ...diagnostics.slice(1).flatMap((row) => [`### ${row.observation}`, row.explanation, row.action, row.check]),
    `## ${extra.planToday}`, ...(page.actionPlan || page.checklist).slice(0, 6).map((text) => `- ${text}`),
    `## ${extra.checklist}`, ...page.checklist.map((text) => `- ${text}`),
    `## ${ui.commonQuestions}`, ...page.faqs.flatMap((faq) => [`### ${faq.question}`, faq.answer]),
    ...(page.appTieIn ? [`## ${page.appTieIn.heading}`, ...page.appTieIn.body] : []),
    `## ${ui.sources}`, ...(page.sources || []).map((source) => `- [${source.label}](${source.href})`), page.safetyNote || ui.disclaimer,
  ].join('\n\n');
}

function legalMarkdown(title: string, sections: LegalSection[], edition: string) {
  return [`# ${title}`, edition, ...sections.flatMap((section) => [`## ${section.title}`, ...section.blocks.map((block) => {
    if (typeof block === 'string') return block;
    if ('ul' in block) return block.ul.map((text) => `- ${text}`).join('\n');
    if ('ol' in block) return block.ol.map((text, index) => `${index + 1}. ${text}`).join('\n');
    if ('note' in block) return `> ${block.note}`;
    return table([block.table.head, block.table.head.map(() => '---'), ...block.table.rows]);
  })])].join('\n\n');
}

export function markdownDocument(path: string, web = false): string | null {
  const segments = path.split('/').filter(Boolean);
  const locale: SiteLocale = isLocale(segments[0]) ? segments.shift() as SiteLocale : 'en';
  const slug = segments.join('/');
  if ((locale === 'en' || locale === 'ru') && ['subscription/privacy', 'subscription/terms'].includes(slug)) {
    const lang = locale;
    if (slug.endsWith('/terms')) return legalMarkdown(termsTitle[lang], termsSections(lang, web), editionLabel('terms', lang))+'\n';
    const identity = serviceOperator;
    const operator = [sellerLine(lang, true), identity.status[lang], identity.registrationNumber ? `${lang === 'ru' ? 'Регистрационный / налоговый номер' : 'Registration / tax number'} ${identity.registrationNumber}` : '', [identity.country[lang], identity.postalAddress].filter(Boolean).join(', '), identity.phone ? `${lang === 'ru' ? 'Телефон' : 'Phone'}: ${identity.phone}` : '', identity.hours[lang]].filter(Boolean).join('  \n');
    return legalMarkdown(privacyTitle[lang], privacySections(lang), editionLabel('privacy', lang))+`\n\n## ${lang === 'ru' ? '14. Оператор' : '14. Operator'}\n\n${operator}\n\n${lang === 'ru' ? 'По вопросам персональных данных напишите нам через форму «Написать нам» на странице поддержки.' : 'For personal data questions use the “Write to us” form on the support page.'}\n`;
  }
  const pilot = pilots.find((article) => article.locale === locale && article.slug === slug);
  if (pilot) return `${pilot.body}\n`;
  if (locale === 'en') {
    const article = english.find((article) => article.slug === slug);
    if (article) return `${article.body}\n`;
  } else {
    const article = getLocalizedTopicPage(locale, slug);
    if (article) return `${topicMarkdown(article, locale)}\n`;
  }
  const copy = siteCopy(locale);
  const prefix = locale === 'en' ? '' : `/${locale}`;
  if (!slug) return [`# ${copy.home.hero.title}`, copy.home.hero.body, `## ${copy.home.plan.title}`, copy.home.plan.body, ...copy.home.plan.steps.map((text) => `- ${text}`), ...copy.home.features.flatMap((feature) => [`## ${feature.title}`, feature.body]), `## ${copy.home.faq.title}`, ...copy.home.faq.items.flatMap((faq) => [`### ${faq.question}`, faq.answer]), `[${copy.home.nav.guides}](${prefix}/guides)`, copy.home.footer].join('\n\n')+'\n';
  if (slug === 'guides') {
    const cards = locale === 'en' ? english.map((article) => ({...article, title: article.heading})) : [...getLocalizedTopicPages(locale).filter((page) => !pilots.some((p) => p.locale === locale && p.slug === page.slug)), ...pilots.filter((p) => p.locale === locale)];
    return [`# ${copy.guides.title}`, copy.guides.body, ...cards.map((page) => `- [${page.title}](${prefix}/${page.slug}): ${page.description}`)].join('\n\n')+'\n';
  }
  if (slug === 'about') return [`# ${copy.about.title}`, copy.about.body, ...copy.about.sections.flatMap((section) => [`## ${section.title}`, section.body]), `## ${copy.about.values.title}`, ...copy.about.values.items.flatMap((value) => [`### ${value.title}`, value.body])].join('\n\n')+'\n';
  if (slug === 'support') return [`# ${copy.support.title}`, copy.support.body, ...copy.support.topics.flatMap((topic) => [`## ${topic.title}`, ...topic.items.flatMap((item) => [`### ${item.question}`, item.answer])]), `## ${copy.support.contact.title}`, copy.support.contact.body, `[${copy.footerLabels.write}](${prefix}/support#contact)`].join('\n\n')+'\n';
  return null;
}

export const documentPaths = [
  '/', '/guides', '/about', ...english.map((article) => `/${article.slug}`),
  ...pilots.map((article) => `/${article.locale}/${article.slug}`),
];

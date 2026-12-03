import english from '../article/english-articles.generated.json';
import pilots from '../article/pilot-articles.generated.json';
import { locales } from '../locales';
import { siteUrl } from '../content';

export function llmsIndex() {
  const slugs = ['newborn-sleep-schedule', '4-month-old-sleep-schedule', 'wake-windows-by-age', 'sleep-regression', 'safe-sleep-for-babies', 'sleep-training-methods-explained'];
  const lines = ['# Yorix', '> Baby sleep and feeding routine app with practical parenting guides.', '## Start here', `- [Home](${siteUrl}/index.md): Yorix app overview.`, `- [Guides](${siteUrl}/guides.md): Browse the English guide library.`, '## English guides'];
  for (const slug of slugs) {
    const article = english.find((entry) => entry.slug === slug);
    if (article) lines.push(`- [${article.heading}](${siteUrl}/${slug}.md): ${article.description}`);
  }
  for (const [locale, label] of [['de', 'Deutsch'], ['es', 'Español'], ['pt', 'Português'], ['ar', 'العربية'], ['tr', 'Türkçe']]) {
    lines.push(`## ${label}`, `- [Guides](${siteUrl}/${locale}/guides.md): Browse guides in this language.`);
    for (const slug of slugs) {
      const article = pilots.find((entry) => entry.locale === locale && entry.slug === slug);
      if (article) lines.push(`- [${article.heading}](${article.canonical}.md): ${article.description}`);
    }
  }
  lines.push('## Other languages');
  for (const locale of locales.filter((value) => !['de', 'es', 'pt', 'ar', 'tr'].includes(value))) lines.push(`- [${locale} home](${siteUrl}/${locale}/index.md): App overview.`, `- [${locale} guides](${siteUrl}/${locale}/guides.md): Guide library.`);
  lines.push('## Optional', `- [About](${siteUrl}/about.md): About Yorix.`, `- [Support](${siteUrl}/support.md): Help and contact.`);
  return lines.join('\n\n')+'\n';
}

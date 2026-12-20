import { t } from '../i18n/de';

/** Help text hidden behind an ⓘ (native <details>: stays open across store ticks only if the panel is not rebuilt). */
export const helpHtml = (text: string): string =>
  `<details class="help"><summary aria-label="${t('helpLabel')}">ⓘ</summary><p>${text}</p></details>`;

export function helpEl(text: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = helpHtml(text);
  d.querySelector('p')!.textContent = text; // text, not HTML
  return d.firstElementChild as HTMLElement;
}

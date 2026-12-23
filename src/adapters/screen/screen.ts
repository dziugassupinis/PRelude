import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import { WORDS } from '../../content/words.ts';
import { readShareForm, type Invitation } from '../../core/invitation.ts';
import { prName, prUrl } from '../../core/pr-ref.ts';
import type { LinkWriter } from '../../ports/outside.ts';
import { copyText } from '../copy/clipboard.ts';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(name: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] { const one = Object.assign(document.createElement(name), props); one.append(...children); return one; }

/** The few words over the picture, and the pull request at the end. */
export function buildScreen(links: LinkWriter) {
  const { dataset } = document.body, end = get('end'), pause = get('pause');
  get('hint').textContent = WORDS.begin; get('keys').textContent = WORDS.soundOff;
  pause.append(make('b', { textContent: WORDS.paused }), make('span', { textContent: WORDS.goOn }), make('small', { textContent: WORDS.soundOff }));

  function showPr(invitation: Invitation | null): void {
    const share = make('button', { type: 'button', className: 'quiet', textContent: WORDS.share, onclick: () => showForm(invitation) });
    if (!invitation) { end.replaceChildren(make('p', { textContent: WORDS.noPr }), make('div', { className: 'row' }, share)); share.className = ''; return; }
    const go = make('a', { className: 'button', href: prUrl(invitation.ref), target: '_blank', rel: 'noopener noreferrer', textContent: WORDS.review });
    end.replaceChildren(make('h2', { textContent: prName(invitation.ref) }), ...(invitation.why ? [make('p', { textContent: invitation.why })] : []), make('div', { className: 'row' }, go, share));
  }
  function showForm(invitation: Invitation | null): void {
    const link = make('input', { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: 'https://github.com/…/pull/12' }), why = make('input', { type: 'text', autocomplete: 'off', maxLength: 120 }), said = make('p'), form = make('form');
    said.setAttribute('role', 'alert');
    form.append(make('label', {}, WORDS.form.link, link), make('label', {}, WORDS.form.why, why), make('div', { className: 'row' }, make('button', { type: 'submit', textContent: WORDS.form.copy }), make('button', { type: 'button', className: 'quiet', textContent: WORDS.form.back, onclick: () => showPr(invitation) })), said);
    form.onsubmit = (event) => {
      event.preventDefault();
      const own = readShareForm({ prLink: link.value, why: why.value });
      if (!own) { said.textContent = WORDS.form.wrong; link.focus(); return; }
      const message = WORDS.message(links.write(own));
      void copyText(message).then((done) => { if (done) said.textContent = WORDS.form.copied; else { const text = make('textarea', { value: message, readOnly: true, rows: 4 }); said.replaceChildren(WORDS.form.failed, text); text.select(); } });
    };
    end.replaceChildren(form); link.focus();
  }

  return {
    ready(): void { dataset.ready = ''; },
    /** The huge name: on, fading, or down to its first two letters. */
    title(state: 'on' | 'gone' | 'pr'): void {
      if (state === 'pr') { const all = get('title').getBoundingClientRect(), pr = get('pr').getBoundingClientRect(); get('title').style.setProperty('--middle', `${((all.left + all.width / 2) - (pr.left + pr.width / 2)) * (21 / 25.5) / innerWidth * 100}vw`); }
      dataset.title = state;
    },
    hint(on: boolean): void { if (on) dataset.hint = ''; else delete dataset.hint; },
    keys(text: string): void { get('keys').textContent = text; get('pause').querySelector('small')!.textContent = text; },
    stage(name: string): void { dataset.stage = name; pause.hidden = name !== 'paused'; },
    reach(on: boolean): void { if (on) dataset.reach = ''; else delete dataset.reach; },
    reveal(invitation: Invitation | null): void { showPr(invitation); end.hidden = false; },
    /** Without the walk there is still the way to the PR. */
    plain(invitation: Invitation | null): void { dataset.plain = ''; showPr(invitation); end.append(make('p', { textContent: WORDS.without })); end.hidden = false; },
  };
}
export type Screen = ReturnType<typeof buildScreen>;

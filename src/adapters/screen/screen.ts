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
  const { dataset } = document.body, end = get('end'), pause = get('pause'), sounds: HTMLButtonElement[] = [], on = { /** The player pressed the sound button. */ sound: (): void => undefined };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let telling = 0;
  const cap = (key: string) => make('kbd', { textContent: key }), rule = (keys: readonly string[], what: string) => make('li', {}, ...keys.map(cap), make('span', { textContent: what }));
  function soundButton(): HTMLButtonElement { const one = make('button', { type: 'button', className: 'sound', onclick: () => { one.blur(); on.sound(); } }, cap(WORDS.sound.key), make('span', { textContent: WORDS.sound.off })); sounds.push(one); return one; }
  /** Everything a player can do, as keys. */
  const manual = () => [make('ul', { className: 'keys' }, ...WORDS.keys.map(([keys, what]) => rule(keys, what))), soundButton()];
  const [opens, escape, leave] = WORDS.full, full = () => make('p', { className: 'full' }, `${opens} `, cap(escape), ` ${leave}`);
  get('hint').append(make('b', { textContent: WORDS.begin }), full()); get('keys').append(...manual()); const within = Object.fromEntries(Object.entries(WORDS.within).map(([name, [keys, what]]) => [name, [...keys.map(cap), make('span', { textContent: what })]])); let shown = '';
  const lessons = Object.fromEntries(Object.entries(WORDS.lessons).map(([name, rules]) => { const list = make('ul', { className: 'keys' }, ...rules.map(([keys, what]) => rule(keys, what))); list.dataset.lesson = name; get('lesson').append(list); return [name, list]; }));
  pause.append(make('b', { textContent: WORDS.paused }), make('span', { textContent: WORDS.goOn }), full(), ...manual());

  /** What stands at the end: the request, which can turn into the form, and below it the way out and who made this. */
  const request = make('div', { className: 'request' }), out = make('button', { type: 'button', className: 'leave', onclick: () => { void document.exitFullscreen().catch(() => undefined); } }, cap(WORDS.exit.key), make('span', { textContent: WORDS.exit.what }));
  const maker = make('p', {}, `${WORDS.made.by} `, make('a', { href: WORDS.made.where, target: '_blank', rel: 'noopener noreferrer', textContent: WORDS.made.who }));
  function finish(invitation: Invitation | null, moving: boolean): void { ask(moving); showPr(invitation); end.replaceChildren(request, make('footer', {}, out, maker)); end.hidden = false; }

  /** The name turns into the request: "elude" fades, and "PR" moves to the end of the sentence that appears before it. */
  function ask(moving: boolean): void {
    const title = get('title'), pr = get('pr'), elude = get('elude'), from = pr.getBoundingClientRect(), tail = elude.getBoundingClientRect(), size = getComputedStyle(title).fontSize;
    const words = WORDS.ask.map((word) => make('span', { textContent: word }));
    title.prepend(...words.flatMap((word) => [word, ' '])); title.setAttribute('aria-label', [...WORDS.ask, 'PR'].join(' ')); dataset.title = 'pr'; elude.remove();
    if (!moving) return;
    const ghost = make('span', { className: 'ghost', textContent: elude.textContent }), to = pr.getBoundingClientRect(), slow = 'cubic-bezier(0.6, 0, 0.1, 1)';
    Object.assign(ghost.style, { left: `${tail.left}px`, top: `${tail.top}px`, fontSize: size }); ghost.setAttribute('aria-hidden', 'true'); get('screen').append(ghost);
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1300, easing: 'ease', fill: 'forwards' }).onfinish = () => { ghost.remove(); };
    pr.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 2200, delay: 700, easing: slow, fill: 'backwards' });
    words.forEach((word, i) => { word.animate([{ opacity: 0, transform: 'translateY(0.12em)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 2100 + i * 330, easing: 'ease-out', fill: 'backwards' }); });
  }
  function showPr(invitation: Invitation | null): void {
    const share = make('button', { type: 'button', className: 'quiet', textContent: WORDS.share, onclick: () => showForm(invitation) });
    if (!invitation) { request.replaceChildren(make('p', { textContent: WORDS.noPr }), make('div', { className: 'row' }, share)); share.className = ''; return; }
    const go = make('a', { className: 'button', href: prUrl(invitation.ref), target: '_blank', rel: 'noopener noreferrer', textContent: WORDS.review });
    request.replaceChildren(make('h2', { textContent: prName(invitation.ref) }), ...(invitation.why ? [make('p', { textContent: invitation.why })] : []), make('div', { className: 'row' }, go, share));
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
    request.replaceChildren(form); link.focus();
  }

  return {
    ready(): void { dataset.ready = ''; },
    on,
    /** The huge name: on, or fading. */
    title(state: 'on' | 'gone'): void { dataset.title = state; },
    hint(on: boolean): void { if (on) dataset.hint = ''; else delete dataset.hint; },
    /** Shows whether the sound is on, on every button and for a moment in the picture. */
    sound(isOn: boolean): void {
      const text = isOn ? WORDS.sound.on : WORDS.sound.off, said = get('said'); for (const button of sounds) { button.lastElementChild!.textContent = text; button.classList.toggle('on', isOn); }
      said.textContent = text; dataset.said = ''; clearTimeout(telling); telling = window.setTimeout(() => { delete dataset.said; }, 1800);
    },
    stage(name: string): void { dataset.stage = name; pause.hidden = name !== 'paused'; },
    /** Something can be opened or touched from here. The first time it also says how. */
    reach(what: keyof typeof WORDS.within | null, teach: boolean): void { if (what === null) { delete dataset.reach; return; } dataset.reach = teach ? 'teach' : ''; if (teach && shown !== what) { shown = what; get('open').replaceChildren(...within[what]!); } },
    /** A hint about something the player hasn't tried yet. */
    teach(lesson: string | null): void { for (const [name, list] of Object.entries(lessons)) list.classList.toggle('on', name === lesson); },
    reveal(invitation: Invitation | null): void { finish(invitation, !calm); },
    /** Without the walk there is still the way to the PR. */
    plain(invitation: Invitation | null): void { dataset.plain = ''; finish(invitation, false); request.append(make('p', { textContent: WORDS.without })); },
  };
}
export type Screen = ReturnType<typeof buildScreen>;

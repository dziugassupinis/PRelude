/** Everything the game says. Nothing before the end may mention a pull request. */
export const WORDS = {
  begin: 'Click to begin', soundOff: 'Sound is off. M turns it on.', soundOn: 'Sound is on. M turns it off.', paused: 'Paused', goOn: 'Click to continue',
  review: 'Review it on GitHub', share: 'Send your own', noPr: 'This one is waiting for a pull request.',
  form: { link: 'Link to your pull request', why: 'What changed, in one line (optional)', copy: 'Copy the invitation', copied: 'Copied. Now paste it into a chat.', wrong: 'That needs the full link to a pull request, ending in /pull/ and a number.', failed: 'The browser refused to copy. Here is the text:', back: 'Back' },
  /** What the author posts. It keeps the secret. */
  message: (link: string) => `Take a five-minute walk. Full screen, sound on if you can.\n${link}`,
  without: 'The walk to it needs a computer with a browser that supports WebGPU, such as a current Chrome or Edge.',
} as const;

/** Everything the game says. Nothing before the end may mention a pull request. */
export const WORDS = {
  begin: 'Click to begin', full: ['Opens in full screen. Press', 'Esc', 'to leave it.'], paused: 'Paused', goOn: 'Click to continue',
  /** Keys and what they do. A word without a key stands for itself. */
  keys: [[['W', 'A', 'S', 'D'], 'Walk'], [['Mouse'], 'Look around'], [['Shift'], 'Run'], [['Space', 'E', 'Click'], 'Open doors']],
  sound: { key: 'M', off: 'Sound is off', on: 'Sound is on' }, /** What can be done right here. */
  within: { door: [['Space', 'E', 'Click'], 'Open the door'], friend: [['Space', 'E', 'Click'], 'Touch'], shell: [['Space', 'E', 'Click'], 'Pick it up'], sky: [['Space', 'E', 'Click'], 'Touch the sky'] },
  /** Shown during the walk, in the moment it helps. */
  lessons: { move: [[['W', 'A', 'S', 'D'], 'Walk'], [['Mouse'], 'Look around']], run: [[['Shift'], 'Hold to run']], listen: [[['M'], 'Listen']] },
  /** What the name turns into, before the PR it ends with. */
  ask: ['please', 'approve', 'my'],
  /** At the very end, below the request. */
  exit: { key: 'Esc', what: 'Leave full screen' }, made: { by: 'PRelude, made by', who: 'dziugassupinis', where: 'https://github.com/dziugassupinis' },
  review: 'Review it on GitHub', share: 'Send your own', noPr: 'This one is waiting for a pull request.',
  form: { link: 'Link to your pull request', why: 'What changed, in one line (optional)', copy: 'Copy the invitation', copied: 'Copied. Now paste it into a chat.', wrong: 'That needs the full link to a pull request, ending in /pull/ and a number.', failed: 'The browser refused to copy. Here is the text:', back: 'Back' },
  /** What the author posts. It keeps the secret. */
  message: (link: string) => `Take a five-minute walk. Full screen, sound on if you can.\n${link}`,
  without: 'The walk to it needs a computer with a browser that supports WebGPU, such as a current Chrome or Edge.',
} as const;

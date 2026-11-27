// Gemini cannot receive a prefilled question by URL, so its link copies the
// question to the clipboard as it opens Gemini in a new tab. Other links are
// plain anchors and need no script.
export function initAskAi(root: ParentNode = document): void {
  for (const block of root.querySelectorAll<HTMLElement>('[data-ask-ai]')) {
    const question = block.dataset.askAi ?? '';
    const status = block.querySelector<HTMLElement>('[data-ask-ai-status]');
    for (const link of block.querySelectorAll<HTMLAnchorElement>(
      'a[data-ask-ai-copy]',
    )) {
      link.addEventListener('click', () => {
        const label = link.dataset.askAiCopy ?? 'the assistant';
        const report = (message: string) => {
          if (status) status.textContent = message;
        };
        if (!navigator.clipboard) {
          report(`Paste this question into ${label}: ${question}`);
          return;
        }
        navigator.clipboard.writeText(question).then(
          () => report(`Question copied. Paste it into ${label}.`),
          () => report(`Paste this question into ${label}: ${question}`),
        );
      });
    }
  }
}

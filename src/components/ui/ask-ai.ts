import {
  askAiLinks,
  askAiPromptQuestion,
  askAiPrompts,
  askAiSectors,
  type AskAiPrompt,
  type AskAiSector,
} from '../../data/site.ts';

// The links work without script, using the default question. With script,
// the visitor can pick a question and a sector, and every link is rewritten
// to carry that question. Gemini cannot receive a prefilled question by URL,
// so its link copies the current question to the clipboard as it opens.
export function initAskAi(root: ParentNode = document): void {
  for (const block of root.querySelectorAll<HTMLElement>('[data-ask-ai]')) {
    const status = block.querySelector<HTMLElement>('[data-ask-ai-status]');
    const controls = block.querySelector<HTMLElement>('[data-ask-ai-controls]');
    const promptSelect = block.querySelector<HTMLSelectElement>(
      '[data-ask-ai-prompt]',
    );
    const sectorSelect = block.querySelector<HTMLSelectElement>(
      '[data-ask-ai-sector]',
    );
    const sectorField = block.querySelector<HTMLElement>(
      '[data-ask-ai-sector-field]',
    );
    const links = [...block.querySelectorAll<HTMLAnchorElement>('ul a')];

    const update = () => {
      const id = (promptSelect?.value ?? 'about') as AskAiPrompt['id'];
      const sector = (sectorSelect?.value ?? askAiSectors[0]) as AskAiSector;
      const prompt = askAiPrompts.find((entry) => entry.id === id);
      if (sectorField) sectorField.hidden = !prompt?.usesSector;
      const question = askAiPromptQuestion(id, sector);
      block.dataset.askAi = question;
      askAiLinks(question).forEach((link, index) => {
        if (links[index]) links[index].href = link.href;
      });
      if (status) status.textContent = '';
    };

    if (controls && promptSelect) {
      controls.hidden = false;
      promptSelect.addEventListener('change', update);
      sectorSelect?.addEventListener('change', update);
    }

    for (const link of block.querySelectorAll<HTMLAnchorElement>(
      'a[data-ask-ai-copy]',
    )) {
      link.addEventListener('click', () => {
        const question = block.dataset.askAi ?? '';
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

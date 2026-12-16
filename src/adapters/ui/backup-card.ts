import { closeButton } from './card-shell';
import type { Ui } from './context';
import { $, esc, isFramed } from './dom';

function saveFile(text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = 'afterglow-progress.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function showBackupCard(ui: Ui) {
  const { guide, card, toast, actions } = ui;
  const load = (text: string) => {
    const ok = guide.importBackup(text);
    if (ok) actions.closeCard();
    toast.notify(ok ? 'Backup loaded' : "That isn't an Afterglow backup");
  };
  card.show(
    `<div class="top"><span>${guide.synced ? 'Saved to your account' : 'Saved on this device'}</span>${closeButton}</div>
    <h2>Back up your progress</h2><p>Copy this text and keep it somewhere safe, or paste it into Afterglow on another device.</p>
    <h3>Your progress</h3><textarea readonly data-a="out" aria-label="Your progress">${esc(guide.exportBackup())}</textarea>
    <div class="act"><button class="main" data-a="copy">Copy</button>${isFramed() ? '' : '<button data-a="file">Save as a file</button>'}</div>
    <h3>Load progress</h3><textarea data-a="in" aria-label="Paste progress here" placeholder="Paste here"></textarea>
    <div class="act"><button data-a="load">Load this text</button><button data-a="pick">Open a file</button></div>`,
    {
      close: () => actions.closeCard(),
      copy: async () => {
        const field = card.field<HTMLTextAreaElement>('out');
        field.select();
        await navigator.clipboard.writeText(field.value).catch(() => document.execCommand('copy'));
        toast.notify('Progress copied');
      },
      file: () => saveFile(guide.exportBackup()),
      load: () => load(card.field<HTMLTextAreaElement>('in').value),
      pick: () => {
        const input = $<HTMLInputElement>('#file');
        input.onchange = async () => {
          const file = input.files?.[0];
          input.value = '';
          if (file) load(await file.text());
        };
        input.click();
      },
    },
  );
}

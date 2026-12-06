export function verifyAssets(progress: (percent: number) => void): Promise<{ version: string; missing: string[] }> {
  return new Promise((resolve, reject) => {
    const controller = navigator.serviceWorker?.controller;
    if (!controller) { reject(new Error('activation')); return; }
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => { channel.port1.close(); reject(new Error('assets')); }, 90_000);
    channel.port1.onmessage = ({ data }) => {
      if (!data.done) { progress(Math.floor(45 * data.checked / data.total)); return; }
      window.clearTimeout(timer);
      channel.port1.close();
      resolve(data);
    };
    controller.postMessage('verify-assets', [channel.port2]);
  });
}

export interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let prompt: InstallPrompt | undefined;
export const installPrompt = () => prompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  prompt = event as InstallPrompt;
  window.dispatchEvent(new Event('abdendance-install'));
});
window.addEventListener('appinstalled', () => {
  prompt = undefined;
  window.dispatchEvent(new Event('abdendance-install'));
});

// Builds the web app for the mobile app and copies it into the native projects.
//   VITE_API_URL=https://play.example.com/api pnpm mobile:sync
// Extra arguments go to `cap sync` (e.g. `android`).
import { execSync } from 'node:child_process';

const api = process.env.VITE_API_URL ?? '';
if (!/^https:\/\//.test(api) && !process.env.CAP_SERVER_URL) {
  console.error(
    'VITE_API_URL must be the absolute https address of the API for the mobile app,\n' +
      'e.g. VITE_API_URL=https://play.example.com/api pnpm mobile:sync\n' +
      '(or use live reload: CAP_SERVER_URL=http://<LAN IP>:5173).',
  );
  process.exit(1);
}
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
run('pnpm exec vite build');
run(`pnpm exec cap sync ${process.argv.slice(2).join(' ')}`.trim());

import { createApp } from './app';
import { loadEnv } from './config/env';
import { openDatabase } from './db/client';
import { createConsoleMailer, createSmtpMailer } from './mail/mailer';

const env = loadEnv();
const database = await openDatabase({ databaseUrl: env.DATABASE_URL, pgliteDir: env.PGLITE_DIR });
const mailer = env.SMTP_URL ? createSmtpMailer(env.SMTP_URL, env.MAIL_FROM) : createConsoleMailer();

const app = createApp({ env, db: database.db, mailer });
const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
  console.log(
    `  database: ${database.kind}${database.kind === 'pglite' ? ` (${env.PGLITE_DIR ?? 'in memory'})` : ''}`,
  );
  console.log(
    `  email:    ${env.SMTP_URL ? env.SMTP_URL.replace(/\/\/[^@]*@/, '//***@') : 'printed to this log'}`,
  );
});
app.realtime.attach(server);
app.realtime.startBots(env.BOTS);

const shutdown = () => {
  app.realtime.close();
  server.close(async () => {
    await database.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

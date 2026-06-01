#!/usr/bin/env node
/**
 * Development helper: launches ngrok and prints webhook registration instructions.
 *
 * Usage: node backend/scripts/ngrok-setup.js
 *
 * Requirements:
 *   - ngrok installed and authenticated (https://ngrok.com/download)
 *   - Backend running on port 4000 (npm run dev)
 *
 * This script is NOT a required dependency. The backend starts normally without it.
 * Its only purpose is to simplify local webhook testing with real WhatsApp / Telegram.
 */

const { execFile, spawn } = require('child_process');

const BACKEND_PORT   = process.env.PORT || 4000;
const NGROK_TIMEOUT_MS = 5000;

const checkNgrokInstalled = () =>
  new Promise((resolve) => {
    execFile('ngrok', ['version'], (err) => resolve(!err));
  });

const extractPublicUrl = (output) => {
  const match = output.match(/url=(https:\/\/[^\s]+)/);
  return match ? match[1] : null;
};

const waitForNgrokUrl = (ngrokProcess) =>
  new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error('Timeout waiting for ngrok URL')), NGROK_TIMEOUT_MS);

    ngrokProcess.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const url = extractPublicUrl(buffer);
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });

    ngrokProcess.stderr.on('data', (chunk) => {
      buffer += chunk.toString();
      const url = extractPublicUrl(buffer);
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });

    ngrokProcess.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

const printInstructions = (publicUrl) => {
  const waWebhook  = `${publicUrl}/api/whatsapp/webhook`;
  const tgWebhook  = `${publicUrl}/api/telegram/webhook`;

  console.log('\n========================================');
  console.log('  CONNEX — Webhook URLs activas');
  console.log('========================================\n');
  console.log(`Tunnel activo: ${publicUrl}\n`);

  console.log('--- WhatsApp (Meta Developer Console) ---');
  console.log(`Webhook URL:   ${waWebhook}`);
  console.log('Pasos:');
  console.log('  1. Ve a developers.facebook.com → tu App → WhatsApp → Configuration');
  console.log('  2. Callback URL: pega la URL de arriba');
  console.log('  3. Verify Token: el mismo que guardaste en Settings → WhatsApp\n');

  console.log('--- Telegram (BotFather o API directa) ---');
  console.log(`Webhook URL:   ${tgWebhook}`);
  console.log('Pasos:');
  console.log('  1. Guarda la config de Telegram en Settings (botToken + secretToken)');
  console.log('  2. El backend registra el webhook automáticamente al guardar la config');
  console.log('  3. O llama manualmente:');
  console.log(`     curl -X POST https://api.telegram.org/bot<TOKEN>/setWebhook \\`);
  console.log(`       -d "url=${tgWebhook}&secret_token=<TU_SECRET>"\n`);

  console.log('Presiona Ctrl+C para detener ngrok.\n');
};

const main = async () => {
  const installed = await checkNgrokInstalled();
  if (!installed) {
    console.error('\nError: ngrok no está instalado o no está en el PATH.');
    console.error('Instálalo en: https://ngrok.com/download');
    console.error('Luego autentícate: ngrok config add-authtoken <TU_TOKEN>\n');
    process.exit(1);
  }

  console.log(`Iniciando ngrok en puerto ${BACKEND_PORT}...`);
  const ngrokProcess = spawn('ngrok', ['http', String(BACKEND_PORT), '--log=stdout'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  ngrokProcess.on('close', (code) => {
    if (code !== 0 && code !== null) console.error(`\nngrok terminó con código ${code}`);
  });

  try {
    const publicUrl = await waitForNgrokUrl(ngrokProcess);
    printInstructions(publicUrl);
  } catch (err) {
    console.error(`\nNo se pudo obtener la URL pública de ngrok: ${err.message}`);
    console.error('Asegúrate de que ngrok está autenticado y el backend está corriendo.\n');
    ngrokProcess.kill();
    process.exit(1);
  }
};

main();

import puppeteer from 'puppeteer';
import http from 'http';
import express from 'express';
import path from 'path';

const app = express();
app.use(express.static(path.resolve('dist')));
app.get('/incoming', (req, res) => res.sendFile(path.resolve('dist/incoming.html')));
app.get('*', (req, res) => res.sendFile(path.resolve('dist/index.html')));

const server = http.createServer(app);

server.listen(4126, async () => {
  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    // Mobile viewport: iPhone 14 / modern Android (390 x 844)
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await page.goto('http://localhost:4126/incoming', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    await page.screenshot({ path: 'screenshots/6_incoming_whatsapp_call.png' });
    console.log('Saved 6_incoming_whatsapp_call.png');

    await browser.close();
  } catch (err) {
    console.error(err);
  } finally {
    server.close();
    process.exit(0);
  }
});

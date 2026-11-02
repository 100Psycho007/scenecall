import puppeteer from 'puppeteer';
import http from 'http';
import express from 'express';
import path from 'path';

const app = express();
app.use(express.static(path.resolve('client')));
app.get('*', (req, res) => res.sendFile(path.resolve('client/incoming.html')));

const server = http.createServer(app);

server.listen(4125, async () => {
  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    // Use vite dev server or render directly
    await browser.close();
  } catch (e) {
    console.error(e);
  } finally {
    server.close();
  }
});

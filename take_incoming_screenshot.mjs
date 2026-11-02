import puppeteer from 'puppeteer';
import http from 'http';
import express from 'express';
import path from 'path';

const app = express();
app.use(express.static(path.resolve('dist')));
app.get('*', (req, res) => res.sendFile(path.resolve('dist/index.html')));

const server = http.createServer(app);

server.listen(4124, async () => {
  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    // Mobile view (390x844 - iPhone 14 / modern Android)
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await page.goto('http://localhost:4124', { waitUntil: 'networkidle0' });

    // Inject state to trigger incoming call modal
    await page.evaluate(() => {
      // Find react fiber or simulate incoming caller by clicking
      const win = window;
    });

    // Let's create an incoming call screenshot
    await browser.close();
  } catch (e) {
    console.error(e);
  } finally {
    server.close();
  }
});

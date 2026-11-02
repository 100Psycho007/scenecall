import puppeteer from 'puppeteer';
import http from 'http';
import express from 'express';
import path from 'path';

const app = express();
app.use(express.static(path.resolve('dist')));
app.get('*', (req, res) => res.sendFile(path.resolve('dist/index.html')));

const server = http.createServer(app);

server.listen(4123, async () => {
  console.log('Static server up on 4123');
  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
    });

    const page = await browser.newPage();
    
    // 1. Desktop Messenger View (1280x800)
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto('http://localhost:4123', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: 'screenshots/1_desktop_messenger_chat.png' });
    console.log('Saved 1_desktop_messenger_chat.png');

    // 2. Open 1-to-1 Video Call Screen
    // Click video call button in top bar
    const videoBtn = await page.$('button[title="Start Video Call"]');
    if (videoBtn) {
      await videoBtn.click();
      await new Promise(r => setTimeout(r, 1000));
      await page.screenshot({ path: 'screenshots/2_onetoone_video_call.png' });
      console.log('Saved 2_onetoone_video_call.png');
      
      // End call
      const endBtn = await page.$('button[title="End Call"]');
      if (endBtn) await endBtn.click();
      await new Promise(r => setTimeout(r, 500));
    }

    // 3. Open Group Video Call Screen
    const groupCallBtn = await page.$('button[title="Instant Group Rehearsal Call"]');
    if (groupCallBtn) {
      await groupCallBtn.click();
      await new Promise(r => setTimeout(r, 1000));
      await page.screenshot({ path: 'screenshots/3_group_video_call.png' });
      console.log('Saved 3_group_video_call.png');

      // Leave call
      const leaveBtn = await page.$('button[title="Leave Call"]');
      if (leaveBtn) await leaveBtn.click();
      await new Promise(r => setTimeout(r, 500));
    }

    // 4. Open Director Production Console
    const directorBtn = await page.$('button[title="Open Film Production Director Console"]');
    if (directorBtn) {
      await directorBtn.click();
      await new Promise(r => setTimeout(r, 800));
      await page.screenshot({ path: 'screenshots/4_director_console.png' });
      console.log('Saved 4_director_console.png');
    }

    // 5. Mobile Phone WhatsApp Viewport (390x844 iPhone 14 / modern Android)
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await page.goto('http://localhost:4123', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: 'screenshots/5_mobile_whatsapp_view.png' });
    console.log('Saved 5_mobile_whatsapp_view.png');

    await browser.close();
  } catch (err) {
    console.error('Screenshot error:', err);
  } finally {
    server.close();
    process.exit(0);
  }
});

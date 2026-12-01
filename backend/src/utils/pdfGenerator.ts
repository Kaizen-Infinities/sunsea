import puppeteer from 'puppeteer';
import { inlineLocalUploads } from '../services/storage';

export const generatePdfFromHtml = async (htmlContent: string): Promise<Buffer> => {
    const browser = await puppeteer.launch({
        headless: true,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-features=FirstPartySets,OptimizationHints,MediaRouter',
        ],
    });

    let page: Awaited<ReturnType<typeof browser.newPage>> | null = null;
    try {
        page = await browser.newPage();
        await page.setContent(inlineLocalUploads(htmlContent), { waitUntil: 'load', timeout: 15000 });

        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '20px',
                right: '20px',
                bottom: '20px',
                left: '20px',
            },
        });

        return Buffer.from(pdfBuffer);
    } finally {
        if (page) {
            await page.close().catch(() => {});
        }
        // On Windows, Chrome temp-profile cleanup inside browser.close() can stall or throw EBUSY;
        // swallow cleanup errors and bound the wait so PDF generation never hangs or crashes Node.
        const closePromise = browser.close().catch(() => {
            try {
                browser.process()?.kill('SIGKILL');
            } catch {
                // ignore kill errors
            }
        });
        await Promise.race([
            closePromise,
            new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
    }
};